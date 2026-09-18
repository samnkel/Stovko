import { useEffect, useMemo, useState } from 'react';
import { tenantsApi, notificationsApi } from '../lib/api';
import { useSearch } from '../lib/search';
import {
  Building2, Plus, X, Bell, Power, PowerOff, Trash2, Send, AlertTriangle,
} from 'lucide-react';

export default function Tenants() {
  const { query } = useSearch();
  const [tenants, setTenants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showNotify, setShowNotify] = useState(false);
  const [form, setForm] = useState({
    name: '', type: 'business', contact_email: '', contact_phone: '',
    city: '', province: '', owner_email: '', owner_password: '', owner_full_name: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Notifications
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifTenantId, setNotifTenantId] = useState(''); // '' = everyone
  const [notifEmergency, setNotifEmergency] = useState(false);
  const [notifSending, setNotifSending] = useState(false);
  const [notifError, setNotifError] = useState('');
  const [recentNotifs, setRecentNotifs] = useState<any[]>([]);
  const [notifTab, setNotifTab] = useState<'send' | 'history'>('send');

  const load = () => {
    setLoading(true);
    tenantsApi.list().then((r) => setTenants(r.data)).catch(console.error).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const loadNotifs = () => {
    notificationsApi.list({ limit: 40 })
      .then((r) => setRecentNotifs(Array.isArray(r.data) ? r.data : []))
      .catch(console.error);
  };

  useEffect(() => {
    if (showNotify) loadNotifs();
  }, [showNotify]);

  const search = (query || '').trim().toLowerCase();
  const filteredTenants = useMemo(() => {
    if (!search) return tenants;
    return tenants.filter((t) => {
      const haystack = [t.name, t.type, t.status, t.contact_email, t.city, t.province]
        .map((v) => String(v ?? '').toLowerCase());
      return haystack.some((v) => v.includes(search));
    });
  }, [tenants, search]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await tenantsApi.create(form);
      setShowForm(false);
      load();
      flash('Organisation registered');
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to create');
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (tenant: any, status: 'active' | 'suspended') => {
    setActionBusy(tenant.id);
    try {
      await tenantsApi.update(tenant.id, { status });
      flash(status === 'active' ? `${tenant.name} activated` : `${tenant.name} deactivated`);
      load();
    } catch (err: any) {
      flash(err.response?.data?.detail || 'Failed to update status');
    } finally {
      setActionBusy(null);
    }
  };

  const handleDelete = async (tenant: any) => {
    if (!window.confirm(`Delete "${tenant.name}" permanently? This cannot be undone.`)) return;
    setActionBusy(tenant.id);
    try {
      await tenantsApi.remove(tenant.id);
      flash(`${tenant.name} deleted`);
      load();
    } catch (err: any) {
      flash(err.response?.data?.detail || 'Failed to delete');
    } finally {
      setActionBusy(null);
    }
  };

  const openNotifyFor = (tenantId?: string) => {
    setNotifTenantId(tenantId || '');
    setNotifTitle('');
    setNotifMessage('');
    setNotifEmergency(false);
    setNotifError('');
    setNotifTab('send');
    setShowNotify(true);
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMessage.trim()) {
      setNotifError('Title and message are required');
      return;
    }
    setNotifSending(true);
    setNotifError('');
    try {
      const res = await notificationsApi.send({
        title: notifTitle.trim(),
        message: notifMessage.trim(),
        tenant_id: notifTenantId || null,
        emergency: notifEmergency,
      });
      flash(
        notifTenantId
          ? `Notification sent (${res.data.created} recipient${res.data.created === 1 ? '' : 's'})`
          : `Emergency broadcast sent to all organisations (${res.data.created} notices)`
      );
      setNotifTitle('');
      setNotifMessage('');
      setNotifEmergency(false);
      loadNotifs();
      setNotifTab('history');
    } catch (err: any) {
      setNotifError(err.response?.data?.detail || 'Failed to send notification');
    } finally {
      setNotifSending(false);
    }
  };

  const statusStyle = (status: string) => {
    if (status === 'active') return { background: '#d1fae5', color: '#065f46' };
    if (status === 'suspended') return { background: '#fee2e2', color: '#991b1b' };
    if (status === 'rejected') return { background: '#fee2e2', color: '#991b1b' };
    return { background: '#fef3c7', color: '#92400e' };
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700 }}>Organizations</h1>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => openNotifyFor()}
            style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px',
              borderRadius: 12, border: '1.5px solid #e9d5ff', background: '#fff',
              color: '#7c3aed', fontWeight: 600, fontSize: 14, cursor: 'pointer',
            }}
          >
            <Bell size={16} /> Notifications
          </button>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '10px 18px',
              borderRadius: 12, border: 'none', background: 'linear-gradient(135deg, #a855f7, #ec4899)',
              color: '#fff', fontWeight: 600, fontSize: 14, cursor: 'pointer',
            }}
          >
            <Plus size={16} /> Register Organization
          </button>
        </div>
      </div>

      {toast && (
        <div style={{
          marginBottom: 16, padding: '12px 14px', borderRadius: 10,
          background: '#ecfdf5', color: '#065f46', fontSize: 14, fontWeight: 500,
        }}>
          {toast}
        </div>
      )}

      {/* Register modal */}
      {showForm && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 100,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
        }}>
          <form onSubmit={handleCreate} style={{
            background: '#fff', borderRadius: 20, padding: 32, width: 480, maxHeight: '90vh', overflow: 'auto',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
              <h2 style={{ fontSize: 18, fontWeight: 600 }}>Register Organization</h2>
              <button type="button" onClick={() => setShowForm(false)} style={{ background: 'none', border: 'none' }}><X size={20} /></button>
            </div>
            {error && <div style={{ background: '#fef2f2', color: '#dc2626', padding: 12, borderRadius: 10, marginBottom: 16, fontSize: 13 }}>{error}</div>}
            {[
              { key: 'name', label: 'Organization Name', type: 'text' },
              { key: 'type', label: 'Type', type: 'select', options: ['business', 'factory', 'delivery'] },
              { key: 'contact_email', label: 'Contact Email', type: 'email' },
              { key: 'contact_phone', label: 'Phone', type: 'text' },
              { key: 'city', label: 'City', type: 'text' },
              { key: 'province', label: 'Province', type: 'text' },
              { key: 'owner_full_name', label: 'Owner Full Name', type: 'text' },
              { key: 'owner_email', label: 'Owner Email', type: 'email' },
              { key: 'owner_password', label: 'Owner Password', type: 'password' },
            ].map((f) => (
              <div key={f.key} style={{ marginBottom: 14 }}>
                <label style={{ fontSize: 13, fontWeight: 500, display: 'block', marginBottom: 4 }}>{f.label}</label>
                {f.type === 'select' ? (
                  <select value={(form as any)[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid #e9d5ff', fontSize: 14 }}>
                    {f.options!.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <input type={f.type} required value={(form as any)[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid #e9d5ff', fontSize: 14 }} />
                )}
              </div>
            ))}
            <button type="submit" disabled={saving} style={{
              width: '100%', padding: 12, borderRadius: 12, border: 'none', marginTop: 8,
              background: 'linear-gradient(135deg, #a855f7, #ec4899)', color: '#fff', fontWeight: 600,
            }}>
              {saving ? 'Creating...' : 'Create Organization'}
            </button>
          </form>
        </div>
      )}

      {/* Notifications panel */}
      {showNotify && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(17,24,39,0.45)', zIndex: 110,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
        }}>
          <div style={{
            width: '100%', maxWidth: 560, maxHeight: '90vh', overflow: 'auto',
            background: '#fff', borderRadius: 18, border: '1px solid #e9d5ff',
            boxShadow: '0 24px 60px rgba(0,0,0,0.2)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 22px', borderBottom: '1px solid #f3e8ff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{
                  width: 36, height: 36, borderRadius: 10,
                  background: 'linear-gradient(135deg, #a855f7, #ec4899)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Bell size={18} color="#fff" />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 17 }}>Notifications</div>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>Message one organisation or broadcast to all</div>
                </div>
              </div>
              <button type="button" onClick={() => setShowNotify(false)} style={{ background: 'none', border: 'none', color: '#6b7280' }}><X size={20} /></button>
            </div>

            <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid #f3e8ff' }}>
              {(['send', 'history'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setNotifTab(tab)}
                  style={{
                    flex: 1, padding: '12px 16px', border: 'none', cursor: 'pointer',
                    background: notifTab === tab ? '#faf5ff' : '#fff',
                    color: notifTab === tab ? '#7c3aed' : '#6b7280',
                    fontWeight: 600, fontSize: 13,
                    borderBottom: notifTab === tab ? '2px solid #a855f7' : '2px solid transparent',
                  }}
                >
                  {tab === 'send' ? 'Send' : 'History'}
                </button>
              ))}
            </div>

            {notifTab === 'send' ? (
              <form onSubmit={handleSendNotification} style={{ padding: 22 }}>
                {notifError && (
                  <div style={{ background: '#fef2f2', color: '#dc2626', padding: 12, borderRadius: 10, marginBottom: 14, fontSize: 13 }}>
                    {notifError}
                  </div>
                )}

                <label style={{ fontSize: 13, fontWeight: 500, display: 'block', marginBottom: 6 }}>Recipient</label>
                <select
                  value={notifTenantId}
                  onChange={(e) => setNotifTenantId(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid #e9d5ff', fontSize: 14, marginBottom: 14 }}
                >
                  <option value="">All organisations (broadcast)</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>{t.name} ({t.type})</option>
                  ))}
                </select>

                <label style={{
                  display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14,
                  padding: '10px 12px', borderRadius: 10, background: notifEmergency ? '#fef2f2' : '#faf5ff',
                  border: `1px solid ${notifEmergency ? '#fecaca' : '#e9d5ff'}`, cursor: 'pointer',
                }}>
                  <input
                    type="checkbox"
                    checked={notifEmergency}
                    onChange={(e) => setNotifEmergency(e.target.checked)}
                  />
                  <AlertTriangle size={16} color={notifEmergency ? '#dc2626' : '#a855f7'} />
                  <span style={{ fontSize: 13, fontWeight: 600, color: notifEmergency ? '#991b1b' : '#4b5563' }}>
                    Mark as emergency
                  </span>
                </label>

                <label style={{ fontSize: 13, fontWeight: 500, display: 'block', marginBottom: 6 }}>Title</label>
                <input
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  placeholder="e.g. System maintenance tonight"
                  required
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid #e9d5ff', fontSize: 14, marginBottom: 14 }}
                />

                <label style={{ fontSize: 13, fontWeight: 500, display: 'block', marginBottom: 6 }}>Message</label>
                <textarea
                  value={notifMessage}
                  onChange={(e) => setNotifMessage(e.target.value)}
                  placeholder="Write the full message for the organisation(s)..."
                  required
                  rows={5}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid #e9d5ff', fontSize: 14, marginBottom: 16, resize: 'vertical', fontFamily: 'inherit' }}
                />

                <button
                  type="submit"
                  disabled={notifSending}
                  style={{
                    width: '100%', padding: 12, borderRadius: 12, border: 'none',
                    background: notifEmergency
                      ? 'linear-gradient(135deg, #ef4444, #dc2626)'
                      : 'linear-gradient(135deg, #a855f7, #ec4899)',
                    color: '#fff', fontWeight: 600, fontSize: 14,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    cursor: notifSending ? 'wait' : 'pointer',
                  }}
                >
                  <Send size={16} />
                  {notifSending
                    ? 'Sending...'
                    : notifTenantId
                      ? 'Send to organisation'
                      : notifEmergency
                        ? 'Broadcast emergency to everyone'
                        : 'Broadcast to all organisations'}
                </button>
              </form>
            ) : (
              <div style={{ padding: 16 }}>
                {recentNotifs.length === 0 ? (
                  <p style={{ textAlign: 'center', color: '#9ca3af', padding: 28, fontSize: 14 }}>No notifications sent yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {recentNotifs.map((n) => (
                      <div key={n.id} style={{
                        padding: '12px 14px', borderRadius: 12, border: '1px solid #f3e8ff',
                        background: n.type === 'emergency' ? '#fef2f2' : '#faf5ff',
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                          <strong style={{ fontSize: 13 }}>{n.title}</strong>
                          <span style={{
                            fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20,
                            background: n.type === 'emergency' ? '#fee2e2' : '#ede9fe',
                            color: n.type === 'emergency' ? '#991b1b' : '#5b21b6',
                            textTransform: 'capitalize', whiteSpace: 'nowrap',
                          }}>
                            {n.type}
                          </span>
                        </div>
                        <div style={{ fontSize: 13, color: '#4b5563', marginBottom: 6 }}>{n.message}</div>
                        <div style={{ fontSize: 11, color: '#9ca3af' }}>
                          To: {n.tenant_name || 'All'} · {n.created_at ? new Date(n.created_at).toLocaleString() : '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {loading ? <p style={{ color: '#9ca3af' }}>Loading...</p> : (
        <div style={{ background: '#fff', borderRadius: 16, border: '1px solid #f3e8ff', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#faf5ff', textAlign: 'left' }}>
                <th style={{ padding: '12px 16px', color: '#6b7280', fontWeight: 500 }}>Name</th>
                <th style={{ padding: '12px 16px', color: '#6b7280', fontWeight: 500 }}>Type</th>
                <th style={{ padding: '12px 16px', color: '#6b7280', fontWeight: 500 }}>Status</th>
                <th style={{ padding: '12px 16px', color: '#6b7280', fontWeight: 500 }}>Email</th>
                <th style={{ padding: '12px 16px', color: '#6b7280', fontWeight: 500 }}>City</th>
                <th style={{ padding: '12px 16px', color: '#6b7280', fontWeight: 500 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredTenants.map((t) => {
                const busy = actionBusy === t.id;
                const isActive = t.status === 'active';
                return (
                  <tr key={t.id} style={{ borderTop: '1px solid #f3e8ff' }}>
                    <td style={{ padding: '14px 16px', fontWeight: 500 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <Building2 size={16} color="#a855f7" /> {t.name}
                      </span>
                    </td>
                    <td style={{ padding: '14px 16px', textTransform: 'capitalize' }}>{t.type}</td>
                    <td style={{ padding: '14px 16px' }}>
                      <span style={{
                        padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 500,
                        ...statusStyle(t.status),
                      }}>{t.status}</span>
                    </td>
                    <td style={{ padding: '14px 16px' }}>{t.contact_email}</td>
                    <td style={{ padding: '14px 16px' }}>{t.city || '—'}</td>
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          title="Notify this organisation"
                          disabled={busy}
                          onClick={() => openNotifyFor(t.id)}
                          style={{
                            padding: '6px 8px', borderRadius: 8, border: '1px solid #e9d5ff',
                            background: '#fff', color: '#7c3aed', cursor: 'pointer',
                          }}
                        >
                          <Bell size={14} />
                        </button>
                        {isActive ? (
                          <button
                            type="button"
                            title="Deactivate"
                            disabled={busy}
                            onClick={() => setStatus(t, 'suspended')}
                            style={{
                              padding: '6px 8px', borderRadius: 8, border: '1px solid #fecaca',
                              background: '#fff', color: '#dc2626', cursor: 'pointer',
                              display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600,
                            }}
                          >
                            <PowerOff size={14} /> Off
                          </button>
                        ) : (
                          <button
                            type="button"
                            title="Activate"
                            disabled={busy}
                            onClick={() => setStatus(t, 'active')}
                            style={{
                              padding: '6px 8px', borderRadius: 8, border: '1px solid #a7f3d0',
                              background: '#fff', color: '#059669', cursor: 'pointer',
                              display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600,
                            }}
                          >
                            <Power size={14} /> On
                          </button>
                        )}
                        <button
                          type="button"
                          title="Delete organisation"
                          disabled={busy}
                          onClick={() => handleDelete(t)}
                          style={{
                            padding: '6px 8px', borderRadius: 8, border: '1px solid #fecaca',
                            background: '#fef2f2', color: '#b91c1c', cursor: 'pointer',
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredTenants.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ padding: 32, textAlign: 'center', color: '#9ca3af' }}>
                    {search ? `No organizations matched "${search}"` : 'No organizations yet'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
