import { useEffect, useState } from 'react';
import { useAuth } from '../lib/auth';
import { useSearch } from '../lib/search';
import { authApi, tenantsApi } from '../lib/api';
import { Shield, User, Building2, KeyRound, Moon, Sun } from 'lucide-react';

export default function Settings() {
  const { user, currentTenant, tenants } = useAuth();
  const { query } = useSearch();
  const search = (query || '').trim().toLowerCase();
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('stovko_theme') === 'dark');
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState(currentTenant?.name || '');
  const [contactPhone, setContactPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingOrg, setSavingOrg] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setFullName(user?.full_name || '');
  }, [user]);

  useEffect(() => {
    setBusinessName(currentTenant?.name || '');
  }, [currentTenant]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    localStorage.setItem('stovko_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const toggleDark = () => setDarkMode((v) => !v);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setMessage(null);
    try {
      const { data } = await authApi.updateProfile({
        full_name: fullName.trim(),
        phone: phone.trim() || undefined,
      });
      const stored = JSON.parse(localStorage.getItem('stovko_user') || '{}');
      const next = { ...stored, full_name: data.full_name, avatar_url: data.avatar_url };
      localStorage.setItem('stovko_user', JSON.stringify(next));
      setMessage('Profile updated successfully');
      window.location.reload();
    } catch (err: any) {
      setMessage(err.response?.data?.detail || 'Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const saveOrganisation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentTenant?.id) return;
    setSavingOrg(true);
    setMessage(null);
    try {
      const { data } = await tenantsApi.update(currentTenant.id, {
        name: businessName.trim(),
        contact_phone: contactPhone.trim() || undefined,
      });
      const nextTenant = { ...currentTenant, name: data.name };
      localStorage.setItem('stovko_tenant', JSON.stringify(nextTenant));
      const list = tenants.map((t) => (t.id === data.id ? { ...t, name: data.name } : t));
      localStorage.setItem('stovko_tenants', JSON.stringify(list));
      setMessage('Business details updated successfully');
      window.location.reload();
    } catch (err: any) {
      setMessage(err.response?.data?.detail || 'Failed to update business details');
    } finally {
      setSavingOrg(false);
    }
  };

  const cardStyle: React.CSSProperties = {
    background: 'var(--card-bg, #fff)',
    borderRadius: 16,
    border: '1px solid var(--border, #e9d5ff)',
    padding: 24,
    marginBottom: 20,
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '10px 12px',
    borderRadius: 10,
    border: '1.5px solid var(--border, #e9d5ff)',
    fontSize: 14,
    background: 'var(--input-bg, #fff)',
    color: 'var(--text, #1f2937)',
    marginTop: 4,
  };

  const btnStyle: React.CSSProperties = {
    marginTop: 14,
    padding: '10px 18px',
    borderRadius: 12,
    border: 'none',
    background: 'linear-gradient(135deg, #a855f7, #ec4899)',
    color: '#fff',
    fontWeight: 600,
    fontSize: 14,
  };

  return (
    <div style={{ maxWidth: 720 }}>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8, color: 'var(--text, #1f2937)' }}>Settings</h1>
      <p style={{ color: 'var(--text-muted, #6b7280)', marginBottom: 28 }}>
        Account, appearance, and organisation preferences.
      </p>

      {message && (
        <div
          style={{
            marginBottom: 16,
            padding: '12px 14px',
            borderRadius: 10,
            background: message.includes('success') ? '#ecfdf5' : '#fef2f2',
            color: message.includes('success') ? '#065f46' : '#991b1b',
            fontSize: 14,
          }}
        >
          {message}
        </div>
      )}

      {/* Appearance / Dark mode */}
      {(!search || 'appearance light dark theme mode'.includes(search)) && (
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: darkMode ? '#1f2937' : '#f3e8ff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {darkMode ? <Moon size={20} color="#c084fc" /> : <Sun size={20} color="#a855f7" />}
            </div>
            <div>
              <div style={{ fontWeight: 600, color: 'var(--text, #1f2937)' }}>Appearance</div>
              <div style={{ fontSize: 13, color: 'var(--text-muted, #6b7280)' }}>
                Switch between light and dark theme
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleDark}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 16px',
              borderRadius: 12,
              border: '1.5px solid var(--border, #e9d5ff)',
              background: darkMode ? '#312e81' : '#faf5ff',
              color: darkMode ? '#e9d5ff' : '#6b21a8',
              fontWeight: 600,
              fontSize: 13,
            }}
          >
            {darkMode ? <Sun size={16} /> : <Moon size={16} />}
            {darkMode ? 'Light mode' : 'Dark mode'}
          </button>
        </div>
      </div>
      )}

      {/* Profile edit */}
      {(!search || 'profile name email role phone contact account'.includes(search)) && (
      <form onSubmit={saveProfile} style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: '#f3e8ff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <User size={20} color="#a855f7" />
          </div>
          <div>
            <div style={{ fontWeight: 600, color: 'var(--text, #1f2937)' }}>Profile</div>
            <div style={{ fontSize: 13, color: 'var(--text-muted, #6b7280)' }}>Update your name and contact</div>
          </div>
        </div>
        <div style={{ display: 'grid', gap: 12, fontSize: 14 }}>
          <label>
            <span style={{ color: 'var(--text-muted, #6b7280)' }}>Full name</span>
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} style={inputStyle} />
          </label>
          <label>
            <span style={{ color: 'var(--text-muted, #6b7280)' }}>Contact phone</span>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +27 82 123 4567"
              style={inputStyle}
            />
          </label>
          <div>
            <span style={{ color: 'var(--text-muted, #6b7280)' }}>Email:</span>{' '}
            <strong>{user?.email || '—'}</strong>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted, #6b7280)' }}>Role:</span>{' '}
            <strong>{user?.is_superadmin ? 'Platform Admin' : currentTenant?.role || 'Member'}</strong>
          </div>
        </div>
        <button type="submit" disabled={savingProfile} style={btnStyle}>
          {savingProfile ? 'Saving...' : 'Save profile'}
        </button>
      </form>
      )}

      {/* Organisation */}
      {currentTenant && (!search || 'business organisation organization company name contact phone type status'.includes(search)) && (
        <form onSubmit={saveOrganisation} style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: '#fce7f3',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Building2 size={20} color="#ec4899" />
            </div>
            <div>
              <div style={{ fontWeight: 600, color: 'var(--text, #1f2937)' }}>Business / Organisation</div>
              <div style={{ fontSize: 13, color: 'var(--text-muted, #6b7280)' }}>
                Change business name and contact
              </div>
            </div>
          </div>
          <div style={{ display: 'grid', gap: 12, fontSize: 14 }}>
            <label>
              <span style={{ color: 'var(--text-muted, #6b7280)' }}>Business name</span>
              <input
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label>
              <span style={{ color: 'var(--text-muted, #6b7280)' }}>Business contact phone</span>
              <input
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Business phone number"
                style={inputStyle}
              />
            </label>
            <div>
              <span style={{ color: 'var(--text-muted, #6b7280)' }}>Type:</span>{' '}
              <strong style={{ textTransform: 'capitalize' }}>{currentTenant.type}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted, #6b7280)' }}>Status:</span>{' '}
              <strong style={{ textTransform: 'capitalize' }}>{currentTenant.status}</strong>
            </div>
          </div>
          <button type="submit" disabled={savingOrg} style={btnStyle}>
            {savingOrg ? 'Saving...' : 'Save business details'}
          </button>
        </form>
      )}

      {(!search || 'security password token rate limit credential https'.includes(search)) && (
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: '#ecfdf5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Shield size={20} color="#10b981" />
          </div>
          <div>
            <div style={{ fontWeight: 600, color: 'var(--text, #1f2937)' }}>Security notes</div>
            <div style={{ fontSize: 13, color: 'var(--text-muted, #6b7280)' }}>Applied hardening in this build</div>
          </div>
        </div>
        <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text, #374151)', fontSize: 14, lineHeight: 1.7 }}>
          <li>Access tokens expire after 30 minutes (refresh supported)</li>
          <li>Login & password-reset endpoints are rate-limited</li>
          <li>Passwords require uppercase, lowercase, digit & special character</li>
          <li>Security response headers (X-Frame-Options, nosniff, etc.) are enabled</li>
          <li>Never share your credentials. Change any temporary password immediately.</li>
        </ul>
        <div
          style={{
            marginTop: 16,
            padding: 12,
            borderRadius: 10,
            background: 'var(--table-header-bg, #faf5ff)',
            display: 'flex',
            gap: 10,
            alignItems: 'flex-start',
            fontSize: 13,
            color: '#6b21a8',
          }}
        >
          <KeyRound size={16} style={{ marginTop: 2, flexShrink: 0 }} />
          <span>
            For production: set a long random <code>SECRET_KEY</code>, use HTTPS, configure SMTP, and replace the
            in-memory rate limiter with Redis.
          </span>
        </div>
      </div>
      )}
    </div>
  );
}
