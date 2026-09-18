import { useEffect, useMemo, useState } from 'react';
import { ordersApi, productsApi, tenantsApi } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useSearch } from '../lib/search';
import { Plus, X, Trash2 } from 'lucide-react';

export default function Orders() {
  const { currentTenant } = useAuth();
  const { query } = useSearch();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [factories, setFactories] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [form, setForm] = useState({ seller_tenant_id: '', product_id: '', quantity: 1, notes: '' });
  const isBusiness = currentTenant?.type === 'business';
  const isFactory = currentTenant?.type === 'factory';
  const isDelivery = currentTenant?.type === 'delivery';

  const load = () => {
    setLoading(true);
    ordersApi.list().then((r) => setOrders(r.data)).catch(console.error).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const openForm = async () => {
    setShowForm(true);
    try {
      const t = await tenantsApi.list({ type: 'factory' });
      setFactories(t.data.filter((x: any) => x.status === 'active'));
    } catch {}
  };

  const onFactoryChange = async (id: string) => {
    setForm({ ...form, seller_tenant_id: id, product_id: '' });
    if (id) {
      const p = await productsApi.list({ tenant_id: id });
      setProducts(p.data);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ordersApi.create({
        seller_tenant_id: form.seller_tenant_id,
        items: [{ product_id: form.product_id, quantity: Number(form.quantity) }],
        notes: form.notes,
      });
      setShowForm(false);
      load();
    } catch (err) {
      console.error(err);
      alert('Failed to create order');
    }
  };

  const updateStatus = async (id: string, status: string) => {
    try {
      await ordersApi.updateStatus(id, status);
      load();
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.detail || 'Could not update order status');
    }
  };

  const cancelOrder = async (id: string) => {
    if (!window.confirm('Cancel this pending order?')) return;
    await updateStatus(id, 'cancelled');
  };

  const clearOrder = async (id: string, status?: string) => {
    const label = status === 'cancelled' ? 'cancelled order' : 'order';
    if (!window.confirm(`Permanently delete this ${label} from your history? This cannot be undone.`)) return;
    try {
      await ordersApi.clear(id);
      load();
    } catch (err: any) {
      const detail = err.response?.data?.detail;
      alert(typeof detail === 'string' ? detail : 'Could not delete order');
    }
  };

  const canDeleteOrder = (status: string) => {
    const s = String(status || '').toLowerCase().trim().split('.').pop() || '';
    return ['delivered', 'completed', 'cancelled'].includes(s);
  };

  const requestDelivery = async (id: string) => {
    try {
      await ordersApi.requestDelivery(id);
      load();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Could not request delivery');
    }
  };

  const updateDeliveryStatus = async (id: string, status: string, notes?: string) => {
    try {
      await ordersApi.updateDeliveryStatus(id, status, notes);
      load();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Could not update delivery status');
    }
  };

  const search = (query || '').trim().toLowerCase();
  const filteredOrders = useMemo(() => {
    if (!search) return orders;
    return orders.filter((o) => {
      const haystack = [
        o.order_number,
        o.buyer_name,
        o.seller_name,
        o.status,
        o.delivery_status,
      ].map((v) => String(v ?? '').toLowerCase());
      return haystack.some((v) => v.includes(search));
    });
  }, [orders, search]);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700 }}>Orders</h1>
        {isBusiness && (
          <button onClick={openForm} style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '10px 18px',
            borderRadius: 12, border: 'none', background: 'linear-gradient(135deg, #a855f7, #ec4899)',
            color: '#fff', fontWeight: 600, fontSize: 14,
          }}>
            <Plus size={16} /> Place Order
          </button>
        )}
      </div>

      {showForm && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <form onSubmit={handleCreate} style={{ background: '#fff', borderRadius: 20, padding: 32, width: 420 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
              <h2 style={{ fontSize: 18, fontWeight: 600 }}>New Order</h2>
              <button type="button" onClick={() => setShowForm(false)} style={{ background: 'none', border: 'none' }}><X size={20} /></button>
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 13, fontWeight: 500, display: 'block', marginBottom: 4 }}>Factory</label>
              <select required value={form.seller_tenant_id} onChange={(e) => onFactoryChange(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid #e9d5ff', fontSize: 14 }}>
                <option value="">Select factory...</option>
                {factories.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 13, fontWeight: 500, display: 'block', marginBottom: 4 }}>Product</label>
              <select required value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid #e9d5ff', fontSize: 14 }}>
                <option value="">Select product...</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name} — R{p.base_price}</option>)}
              </select>
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 13, fontWeight: 500, display: 'block', marginBottom: 4 }}>Quantity</label>
              <input type="number" min={1} required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid #e9d5ff', fontSize: 14 }} />
            </div>
            <button type="submit" style={{
              width: '100%', padding: 12, borderRadius: 12, border: 'none',
              background: 'linear-gradient(135deg, #a855f7, #ec4899)', color: '#fff', fontWeight: 600,
            }}>Place Order</button>
          </form>
        </div>
      )}

      {selectedOrder && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(17, 24, 39, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ width: '100%', maxWidth: 640, background: '#fff', borderRadius: 18, border: '1px solid #e9d5ff', boxShadow: '0 24px 60px rgba(0,0,0,0.2)', padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>{selectedOrder.order_number} product list</h2>
                <p style={{ color: '#6b7280', fontSize: 13, margin: '5px 0 0' }}>Buyer: {selectedOrder.buyer_name || 'Business'}</p>
              </div>
              <button type="button" onClick={() => setSelectedOrder(null)} style={{ border: 'none', background: 'none', color: '#6b7280', fontSize: 14 }}>Close</button>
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

      {loading ? <p style={{ color: '#9ca3af' }}>Loading...</p> : (
        <div style={{ background: '#fff', borderRadius: 16, border: '1px solid #f3e8ff', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#faf5ff', textAlign: 'left' }}>
                <th style={{ padding: '12px 16px', color: '#6b7280' }}>Order #</th>
                <th style={{ padding: '12px 16px', color: '#6b7280' }}>{isFactory ? 'Buyer' : 'Seller'}</th>
                <th style={{ padding: '12px 16px', color: '#6b7280' }}>Status</th>
                {(isFactory || isDelivery) && <th style={{ padding: '12px 16px', color: '#6b7280' }}>Delivery</th>}
                <th style={{ padding: '12px 16px', color: '#6b7280' }}>Amount</th>
                <th style={{ padding: '12px 16px', color: '#6b7280' }}>Date</th>
                <th style={{ padding: '12px 16px', color: '#6b7280' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.map((o) => (
                <tr key={o.id} style={{ borderTop: '1px solid #f3e8ff' }}>
                  <td style={{ padding: '14px 16px', fontWeight: 500 }}>{o.order_number}</td>
                  <td style={{ padding: '14px 16px' }}>{isFactory ? o.buyer_name : o.seller_name}</td>
                  <td style={{ padding: '14px 16px' }}>
                    <span style={{
                      padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 500,
                      background: o.status === 'pending' ? '#fef3c7' : o.status === 'accepted' ? '#dbeafe' : o.status === 'delivered' || o.status === 'completed' ? '#d1fae5' : '#f3e8ff',
                      color: o.status === 'pending' ? '#92400e' : o.status === 'accepted' ? '#1e40af' : o.status === 'delivered' || o.status === 'completed' ? '#065f46' : '#6b21a8',
                    }}>{o.status}</span>
                  </td>
                  {(isFactory || isDelivery) && <td style={{ padding: '14px 16px' }}>
                    <span style={{ color: o.delivery_status === 'assigned' ? '#047857' : '#6b7280', fontSize: 12, fontWeight: 600 }}>{o.delivery_status || 'Not requested'}</span>
                  </td>}
                  <td style={{ padding: '14px 16px' }}>R{Number(o.total_amount).toLocaleString()}</td>
                  <td style={{ padding: '14px 16px', color: '#6b7280' }}>{new Date(o.created_at).toLocaleDateString()}</td>
                  <td style={{ padding: '14px 16px' }}>
                    {isFactory && o.status === 'pending' && (
                      <>
                        <button onClick={() => updateStatus(o.id, 'accepted')} style={{ marginRight: 6, padding: '4px 10px', borderRadius: 8, border: 'none', background: '#d1fae5', color: '#065f46', fontSize: 12, fontWeight: 500 }}>Accept</button>
                        <button onClick={() => updateStatus(o.id, 'cancelled')} style={{ padding: '4px 10px', borderRadius: 8, border: 'none', background: '#fee2e2', color: '#991b1b', fontSize: 12, fontWeight: 500 }}>Reject</button>
                      </>
                    )}
                    {isFactory && o.status === 'accepted' && (
                      <button onClick={() => updateStatus(o.id, 'processing')} style={{ padding: '4px 10px', borderRadius: 8, border: 'none', background: '#e0e7ff', color: '#3730a3', fontSize: 12, fontWeight: 500 }}>Process</button>
                    )}
                    {isFactory && o.status === 'processing' && (
                      <button onClick={() => updateStatus(o.id, 'ready')} style={{ padding: '4px 10px', borderRadius: 8, border: 'none', background: '#dbeafe', color: '#1e40af', fontSize: 12, fontWeight: 500 }}>Mark packed</button>
                    )}
                    {isFactory && o.status === 'ready' && (
                      <>
                        {!o.delivery_status && <button onClick={() => requestDelivery(o.id)} style={{ marginRight: 6, padding: '4px 10px', borderRadius: 8, border: 'none', background: '#f3e8ff', color: '#7c3aed', fontSize: 12, fontWeight: 600 }}>Request delivery</button>}
                        {o.delivery_status === 'assigned' && <button onClick={() => updateStatus(o.id, 'dispatched')} style={{ padding: '4px 10px', borderRadius: 8, border: 'none', background: '#e0e7ff', color: '#3730a3', fontSize: 12, fontWeight: 500 }}>Dispatch</button>}
                      </>
                    )}
                    {isBusiness && o.status === 'dispatched' && (
                      <button onClick={() => updateStatus(o.id, 'delivered')} style={{ padding: '4px 10px', borderRadius: 8, border: 'none', background: '#d1fae5', color: '#065f46', fontSize: 12, fontWeight: 500 }}>Confirm received</button>
                    )}
                    {isBusiness && o.status === 'pending' && (
                      <button onClick={() => cancelOrder(o.id)} style={{ marginLeft: 6, padding: '4px 10px', borderRadius: 8, border: 'none', background: '#fee2e2', color: '#991b1b', fontSize: 12, fontWeight: 500 }}>Cancel order</button>
                    )}
                    {isBusiness && canDeleteOrder(o.status) && (
                      <button
                        type="button"
                        onClick={() => clearOrder(o.id, o.status)}
                        title="Delete from history"
                        style={{
                          marginLeft: 6,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '4px 10px',
                          borderRadius: 8,
                          border: String(o.status).toLowerCase() === 'cancelled' ? '1px solid #fecaca' : '1px solid #e5e7eb',
                          background: String(o.status).toLowerCase() === 'cancelled' ? '#fef2f2' : '#fff',
                          color: String(o.status).toLowerCase() === 'cancelled' ? '#b91c1c' : '#6b7280',
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        <Trash2 size={12} />
                        {String(o.status).toLowerCase() === 'cancelled' ? 'Delete' : 'Clear'}
                      </button>
                    )}
                    {isDelivery && o.delivery_status === 'pending' && (
                      <>
                        <button onClick={() => updateDeliveryStatus(o.id, 'assigned')} style={{ marginRight: 6, padding: '4px 10px', borderRadius: 8, border: 'none', background: '#d1fae5', color: '#065f46', fontSize: 12, fontWeight: 500 }}>Accept delivery</button>
                        <button onClick={() => updateDeliveryStatus(o.id, 'cancelled', 'Delivery request rejected')} style={{ padding: '4px 10px', borderRadius: 8, border: 'none', background: '#fee2e2', color: '#991b1b', fontSize: 12, fontWeight: 500 }}>Reject</button>
                      </>
                    )}
                    {isDelivery && o.delivery_status && o.delivery_status !== 'cancelled' && (
                      <button onClick={() => {
                        const next = window.prompt('Enter delivery status: assigned, picked_up, in_transit, delivered', o.delivery_status);
                        const notes = window.prompt('Delivery status notes (optional)', o.delivery_notes || '');
                        if (next && ['assigned', 'picked_up', 'in_transit', 'delivered'].includes(next)) updateDeliveryStatus(o.id, next, notes || undefined);
                      }} style={{ marginLeft: 6, padding: '4px 10px', borderRadius: 8, border: '1px solid #e9d5ff', background: '#fff', color: '#7c3aed', fontSize: 12, fontWeight: 600 }}>Update delivery</button>
                    )}
                    {isFactory && (
                      <button type="button" onClick={() => setSelectedOrder(o)} style={{ marginLeft: 6, padding: '4px 10px', borderRadius: 8, border: '1px solid #e9d5ff', background: '#fff', color: '#7c3aed', fontSize: 12, fontWeight: 600 }}>View list</button>
                    )}
                  </td>
                </tr>
              ))}
              {filteredOrders.length === 0 && (
                <tr><td colSpan={isFactory || isDelivery ? 7 : 6} style={{ padding: 32, textAlign: 'center', color: '#9ca3af' }}>{search ? `No orders matched "${search}"` : 'No orders yet'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
