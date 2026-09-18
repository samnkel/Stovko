import { useEffect, useState } from 'react';
import { dashboardApi, ordersApi, tenantsApi } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useSearch } from '../lib/search';
import { Package, ShoppingCart, Users, Wallet, AlertTriangle, X, Factory, Truck, Building2 } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';

interface Stat { label: string; value: string; change?: string; change_type?: string }
interface DashData {
  stats: Stat[];
  recent_orders: any[];
  recent_organizations?: any[];
  low_stock_count: number;
  tenant_name: string;
  tenant_type: string;
}

const iconMap: Record<string, any> = {
  'Inventory Items': Package,
  'Low Stock Alerts': AlertTriangle,
  'Total Orders': ShoppingCart,
  'Pending Orders': ShoppingCart,
  'Total Spent': Wallet,
  'Products': Package,
  'Revenue': Wallet,
  'Total Organizations': Users,
  'Businesses': Building2,
  'Factories': Factory,
  'Deliveries': Truck,
};

const PIE_COLORS = ['#a855f7', '#8b5cf6', '#ec4899'];

const colors = ['#a855f7', '#8b5cf6', '#c084fc', '#ec4899', '#d946ef'];

export default function Dashboard() {
  const { user } = useAuth();
  const { query } = useSearch();
  const [data, setData] = useState<DashData | null>(null);
  const [loading, setLoading] = useState(true);
  const [organizations, setOrganizations] = useState<any[]>([]);
  const [showOrderList, setShowOrderList] = useState(false);
  const [showProductList, setShowProductList] = useState(false);
  const [orders, setOrders] = useState<any[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [ordersLoading, setOrdersLoading] = useState(false);

  useEffect(() => {
    dashboardApi.stats()
      .then((res) => {
        setData(res.data);
        // Prefer organisations from dashboard payload when present
        if (res.data?.tenant_type === 'admin' && Array.isArray(res.data.recent_organizations) && res.data.recent_organizations.length > 0) {
          setOrganizations(res.data.recent_organizations);
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  // Always load full org list for admin so the table is never empty when stats show orgs
  useEffect(() => {
    if (data?.tenant_type !== 'admin') return;
    tenantsApi.list()
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : [];
        // Sort newest first if created_at exists
        list.sort((a: any, b: any) => {
          const da = a.created_at ? new Date(a.created_at).getTime() : 0;
          const db = b.created_at ? new Date(b.created_at).getTime() : 0;
          return db - da;
        });
        setOrganizations(list);
      })
      .catch(console.error);
  }, [data?.tenant_type]);

  const openOrderList = async (orderId?: string) => {
    if (!orderId) setShowOrderList(true);
    setOrdersLoading(true);
    try {
      const response = await ordersApi.list();
      setOrders(response.data);
      if (orderId) {
        setSelectedOrder(response.data.find((order: any) => order.id === orderId) || null);
        setShowProductList(true);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setOrdersLoading(false);
    }
  };

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center', color: '#9ca3af' }}>Loading dashboard...</div>;
  }

  const search = (query || '').trim().toLowerCase();
  const isAdmin = data?.tenant_type === 'admin';
  const filteredRecentOrders = (data?.recent_orders || []).filter((o: any) => {
    if (!search) return true;
    const haystack = [o.order_number, o.status].map((v) => String(v ?? '').toLowerCase());
    return haystack.some((v) => v.includes(search));
  });
  const orgSource = organizations.length > 0
    ? organizations
    : (data?.recent_organizations || []);
  const filteredOrganizations = orgSource.filter((t: any) => {
    if (!search) return true;
    const haystack = [t.name, t.type, t.status, t.city, t.province, t.contact_email]
      .map((v) => String(v ?? '').toLowerCase());
    return haystack.some((v) => v.includes(search));
  });

  return (
    <div>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 26, fontWeight: 700, marginBottom: 4 }}>
          Welcome back, {user?.full_name?.split(' ')[0]}! 👋
        </h1>
        <p style={{ color: '#6b7280', fontSize: 14 }}>
          Here's what's happening with {data?.tenant_name || 'your store'} today.
        </p>
      </div>

      {/* Stat cards — admin: pie + compact type cards */}
      {isAdmin ? (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(260px, 320px) 1fr',
          gap: 16,
          marginBottom: 28,
          alignItems: 'stretch',
        }}>
          {/* Total Organisations pie */}
          <div style={{
            background: '#fff', borderRadius: 16, padding: '16px 18px',
            boxShadow: '0 4px 20px rgba(168,85,247,0.06)',
            border: '1px solid #f3e8ff',
          }}>
            <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 2, fontWeight: 500, letterSpacing: 0.2 }}>Total Organisations</div>
            <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>
              {(data?.stats || []).find((s) => s.label === 'Total Organizations')?.value || orgSource.length || '0'}
            </div>
            {(() => {
              const fromStats = (label: string) => Number((data?.stats || []).find((s) => s.label === label)?.value || 0);
              const fromList = (type: string) => orgSource.filter((t: any) => String(t.type || '').toLowerCase() === type).length;
              const pieData = [
                { name: 'Businesses', value: fromStats('Businesses') || fromList('business') },
                { name: 'Factories', value: fromStats('Factories') || fromList('factory') },
                { name: 'Deliveries', value: fromStats('Deliveries') || fromList('delivery') },
              ].filter((d) => d.value > 0);
              if (pieData.length === 0) {
                return <p style={{ color: '#9ca3af', fontSize: 13, textAlign: 'center', paddingTop: 32 }}>No organisations yet</p>;
              }
              return (
                <ResponsiveContainer width="100%" height={140}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={32}
                      outerRadius={52}
                      paddingAngle={3}
                    >
                      {pieData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => [value, 'Count']} />
                    <Legend verticalAlign="bottom" height={24} iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              );
            })()}
          </div>

          {/* Compact Businesses / Factories / Deliveries */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 12,
            alignContent: 'center',
          }}>
            {([
              { label: 'Businesses' as const, type: 'business', gradient: 'linear-gradient(135deg, #a855f7 0%, #7c3aed 100%)', soft: '#f5f3ff', accent: '#7c3aed' },
              { label: 'Factories' as const, type: 'factory', gradient: 'linear-gradient(135deg, #8b5cf6 0%, #6366f1 100%)', soft: '#eef2ff', accent: '#6366f1' },
              { label: 'Deliveries' as const, type: 'delivery', gradient: 'linear-gradient(135deg, #ec4899 0%, #db2777 100%)', soft: '#fdf2f8', accent: '#db2777' },
            ]).map(({ label, type, gradient, soft, accent }) => {
              const stat = (data?.stats || []).find((s) => s.label === label);
              const Icon = iconMap[label] || Users;
              const count = stat?.value ?? String(orgSource.filter((t: any) => String(t.type || '').toLowerCase() === type).length);
              return (
                <div
                  key={label}
                  style={{
                    position: 'relative',
                    overflow: 'hidden',
                    background: '#fff',
                    borderRadius: 14,
                    padding: '12px 14px',
                    border: '1px solid #f3e8ff',
                    boxShadow: '0 2px 12px rgba(168,85,247,0.06)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    minHeight: 88,
                    maxHeight: 100,
                  }}
                >
                  {/* soft corner glow */}
                  <div style={{
                    position: 'absolute', top: -18, right: -18, width: 64, height: 64,
                    borderRadius: '50%', background: soft, opacity: 0.9, pointerEvents: 'none',
                  }} />
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, position: 'relative' }}>
                    <span style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', letterSpacing: 0.3, textTransform: 'uppercase' }}>
                      {label}
                    </span>
                    <div style={{
                      width: 28, height: 28, borderRadius: 8,
                      background: gradient,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      boxShadow: `0 4px 10px ${accent}33`,
                      flexShrink: 0,
                    }}>
                      <Icon size={14} color="#fff" />
                    </div>
                  </div>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'baseline', gap: 6 }}>
                    <span style={{
                      fontSize: 26, fontWeight: 800, lineHeight: 1,
                      background: gradient,
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      backgroundClip: 'text',
                    }}>
                      {count}
                    </span>
                    <span style={{ fontSize: 11, color: '#9ca3af', fontWeight: 500 }}>registered</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 20,
          marginBottom: 28,
        }}>
          {(data?.stats || []).filter((stat) => !(data?.tenant_type === 'business' && stat.label === 'Total Spent')).map((stat, i) => {
            const Icon = iconMap[stat.label] || Package;
            return (
              <div key={stat.label} style={{
                background: '#fff', borderRadius: 16, padding: 20,
                boxShadow: '0 4px 20px rgba(168,85,247,0.06)',
                border: '1px solid #f3e8ff',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 6 }}>{stat.label}</div>
                    <div style={{ fontSize: 24, fontWeight: 700 }}>{stat.value}</div>
                  </div>
                  <div style={{
                    width: 40, height: 40, borderRadius: 12,
                    background: colors[i % colors.length],
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <Icon size={18} color="#fff" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Recent Organisations (admin) or Recent Orders (other roles) */}
      <div style={{
        background: '#fff', borderRadius: 16, padding: 24,
        boxShadow: '0 4px 20px rgba(168,85,247,0.06)',
        border: '1px solid #f3e8ff',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>
            {isAdmin ? 'Recent Organisations' : 'Recent Orders'}
          </h2>
        </div>

        {isAdmin ? (
          filteredOrganizations.length === 0 ? (
            <p style={{ color: '#9ca3af', fontSize: 14, textAlign: 'center', padding: 24 }}>
              {search ? `No organisations matched "${search}"` : 'No registered organisations yet.'}
            </p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #f3e8ff', textAlign: 'left' }}>
                  <th style={{ padding: '10px 8px', color: '#6b7280', fontWeight: 500 }}>Organisation</th>
                  <th style={{ padding: '10px 8px', color: '#6b7280', fontWeight: 500 }}>Type</th>
                  <th style={{ padding: '10px 8px', color: '#6b7280', fontWeight: 500 }}>Status</th>
                  <th style={{ padding: '10px 8px', color: '#6b7280', fontWeight: 500 }}>Location</th>
                  <th style={{ padding: '10px 8px', color: '#6b7280', fontWeight: 500 }}>Registered</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrganizations.map((t: any) => (
                  <tr key={t.id} style={{ borderBottom: '1px solid #faf5ff' }}>
                    <td style={{ padding: '12px 8px' }}>
                      <div style={{ fontWeight: 600 }}>{t.name}</div>
                      {t.contact_email ? (
                        <div style={{ fontSize: 12, color: '#9ca3af' }}>{t.contact_email}</div>
                      ) : null}
                    </td>
                    <td style={{ padding: '12px 8px', textTransform: 'capitalize' }}>{t.type || '—'}</td>
                    <td style={{ padding: '12px 8px' }}>
                      <span style={{
                        padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 500,
                        background: t.status === 'active' ? '#d1fae5'
                          : t.status === 'pending' ? '#fef3c7'
                          : t.status === 'suspended' || t.status === 'rejected' ? '#fee2e2'
                          : '#e0e7ff',
                        color: t.status === 'active' ? '#065f46'
                          : t.status === 'pending' ? '#92400e'
                          : t.status === 'suspended' || t.status === 'rejected' ? '#991b1b'
                          : '#3730a3',
                        textTransform: 'capitalize',
                      }}>
                        {t.status || '—'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 8px', color: '#6b7280' }}>
                      {[t.city, t.province].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td style={{ padding: '12px 8px', color: '#6b7280' }}>
                      {t.created_at ? new Date(t.created_at).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : (
          filteredRecentOrders.length === 0 ? (
            <p style={{ color: '#9ca3af', fontSize: 14, textAlign: 'center', padding: 24 }}>
              {search ? `No orders matched "${search}"` : 'No orders yet. Start by placing or receiving orders.'}
            </p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #f3e8ff', textAlign: 'left' }}>
                  <th style={{ padding: '10px 8px', color: '#6b7280', fontWeight: 500 }}>Order</th>
                  <th style={{ padding: '10px 8px', color: '#6b7280', fontWeight: 500 }}>Status</th>
                  <th style={{ padding: '10px 8px', color: '#6b7280', fontWeight: 500 }}>Amount</th>
                  <th style={{ padding: '10px 8px', color: '#6b7280', fontWeight: 500 }}>Date</th>
                  {data?.tenant_type === 'factory' && <th style={{ padding: '10px 8px', color: '#6b7280', fontWeight: 500 }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filteredRecentOrders.map((o: any) => (
                  <tr key={o.id} style={{ borderBottom: '1px solid #faf5ff' }}>
                    <td style={{ padding: '12px 8px', fontWeight: 500 }}>{o.order_number}</td>
                    <td style={{ padding: '12px 8px' }}>
                      <span style={{
                        padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 500,
                        background: o.status === 'completed' || o.status === 'delivered' ? '#d1fae5'
                          : o.status === 'pending' ? '#fef3c7'
                          : o.status === 'rejected' || o.status === 'cancelled' ? '#fee2e2'
                          : '#e0e7ff',
                        color: o.status === 'completed' || o.status === 'delivered' ? '#065f46'
                          : o.status === 'pending' ? '#92400e'
                          : o.status === 'rejected' || o.status === 'cancelled' ? '#991b1b'
                          : '#3730a3',
                      }}>
                        {o.status}
                      </span>
                    </td>
                    <td style={{ padding: '12px 8px' }}>R{Number(o.total_amount).toLocaleString()}</td>
                    <td style={{ padding: '12px 8px', color: '#6b7280' }}>
                      {o.created_at ? new Date(o.created_at).toLocaleDateString() : '—'}
                    </td>
                    {data?.tenant_type === 'factory' && <td style={{ padding: '12px 8px' }}>
                      <button type="button" onClick={() => openOrderList(o.id)} style={{ padding: '6px 10px', border: '1px solid #e9d5ff', borderRadius: 8, background: '#fff', color: '#7c3aed', fontWeight: 600, fontSize: 12 }}>View list</button>
                    </td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )
        )}
      </div>

      {showOrderList && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(17, 24, 39, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ width: '100%', maxWidth: 980, maxHeight: '85vh', overflow: 'auto', background: '#fff', borderRadius: 18, border: '1px solid #e9d5ff', boxShadow: '0 24px 60px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px', borderBottom: '1px solid #f3e8ff' }}>
              <div>
                <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Business orders</h2>
                <p style={{ color: '#6b7280', fontSize: 13, margin: '5px 0 0' }}>Review, pack, and dispatch incoming orders.</p>
              </div>
              <button type="button" aria-label="Close order list" onClick={() => setShowOrderList(false)} style={{ border: 'none', background: 'none', color: '#6b7280', padding: 6 }}><X size={20} /></button>
            </div>
            {ordersLoading ? <p style={{ padding: 32, color: '#9ca3af' }}>Loading orders...</p> : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead><tr style={{ background: '#faf5ff', textAlign: 'left' }}>
                    <th style={{ padding: '12px 16px', color: '#6b7280' }}>Order #</th>
                    <th style={{ padding: '12px 16px', color: '#6b7280' }}>Buyer</th>
                    <th style={{ padding: '12px 16px', color: '#6b7280' }}>Status</th>
                    <th style={{ padding: '12px 16px', color: '#6b7280' }}>Amount</th>
                    <th style={{ padding: '12px 16px', color: '#6b7280' }}>Date</th>
                    <th style={{ padding: '12px 16px', color: '#6b7280' }}>Actions</th>
                  </tr></thead>
                  <tbody>
                    {orders.map((order) => <tr key={order.id} style={{ borderTop: '1px solid #f3e8ff' }}>
                      <td style={{ padding: '14px 16px', fontWeight: 600 }}>{order.order_number}</td>
                      <td style={{ padding: '14px 16px' }}>{order.buyer_name || 'Business'}</td>
                      <td style={{ padding: '14px 16px' }}><span style={{ padding: '4px 10px', borderRadius: 20, background: order.status === 'pending' ? '#fef3c7' : order.status === 'rejected' ? '#fee2e2' : '#e0e7ff', color: order.status === 'pending' ? '#92400e' : order.status === 'rejected' ? '#991b1b' : '#3730a3', fontSize: 12, fontWeight: 600 }}>{order.status}</span></td>
                      <td style={{ padding: '14px 16px' }}>R{Number(order.total_amount).toLocaleString()}</td>
                      <td style={{ padding: '14px 16px', color: '#6b7280' }}>{order.created_at ? new Date(order.created_at).toLocaleDateString() : '—'}</td>
                      <td style={{ padding: '14px 16px' }}><button type="button" onClick={() => setSelectedOrder(order)} style={{ padding: '6px 10px', border: '1px solid #e9d5ff', borderRadius: 8, background: '#fff', color: '#7c3aed', fontWeight: 600, fontSize: 12 }}>View list</button></td>
                    </tr>)}
                    {!orders.length && <tr><td colSpan={6} style={{ padding: 32, textAlign: 'center', color: '#9ca3af' }}>No business orders yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {showProductList && selectedOrder && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 110, background: 'rgba(17, 24, 39, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ width: '100%', maxWidth: 640, background: '#fff', borderRadius: 18, border: '1px solid #e9d5ff', boxShadow: '0 24px 60px rgba(0,0,0,0.2)', padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>{selectedOrder.order_number} product list</h2>
              <button type="button" onClick={() => { setShowProductList(false); setSelectedOrder(null); }} style={{ border: 'none', background: 'none', color: '#6b7280', fontSize: 14 }}>Close</button>
            </div>
            {(selectedOrder.items || []).map((item: any) => (
              <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '12px 0', borderTop: '1px solid #e9d5ff', fontSize: 14 }}>
                <span><strong>{item.product_name || 'Product'}</strong><span style={{ color: '#6b7280' }}> · Qty {item.quantity}</span></span>
                <span style={{ color: '#7c3aed', fontWeight: 600 }}>R{Number(item.total_price).toLocaleString()}</span>
              </div>
            ))}
            {!selectedOrder.items?.length && <span style={{ color: '#9ca3af', fontSize: 13 }}>No product details available.</span>}
          </div>
        </div>
      )}
    </div>
  );
}
