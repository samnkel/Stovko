import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Minus, Plus, ShoppingCart, X } from 'lucide-react';
import { ordersApi } from '../lib/api';
import { useAuth } from '../lib/auth';

type ListItem = {
  productId: string;
  name: string;
  tenantId: string;
  tenantName: string;
  unit: string;
  price: number;
  quantity: number;
};

export default function Checkout() {
  const { currentTenant } = useAuth();
  const navigate = useNavigate();
  const [list, setList] = useState<ListItem[]>([]);
  const [listLoaded, setListLoaded] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('eft');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const storageKey = `stovko_shopping_list_${currentTenant?.id}`;

  useEffect(() => {
    const saved = localStorage.getItem(storageKey);
    setList(saved ? JSON.parse(saved) : []);
    setListLoaded(true);
  }, [storageKey]);

  useEffect(() => {
    if (listLoaded && currentTenant?.id) localStorage.setItem(storageKey, JSON.stringify(list));
  }, [list, listLoaded, storageKey, currentTenant?.id]);

  const total = useMemo(() => list.reduce((sum, item) => sum + item.price * item.quantity, 0), [list]);
  const factoryCount = new Set(list.map((item) => item.tenantId)).size;

  const updateQuantity = (productId: string, quantity: number) => {
    if (quantity < 1) {
      setList(list.filter((item) => item.productId !== productId));
      return;
    }
    setList(list.map((item) => item.productId === productId ? { ...item, quantity } : item));
  };

  const submitOrders = async () => {
    if (!list.length) return;
    setSubmitting(true);
    setError('');
    try {
      const grouped = list.reduce<Record<string, ListItem[]>>((groups, item) => {
        groups[item.tenantId] = [...(groups[item.tenantId] || []), item];
        return groups;
      }, {});

      await Promise.all(Object.entries(grouped).map(([factoryId, items]) => ordersApi.create({
        seller_tenant_id: factoryId,
        items: items.map((item) => ({ product_id: item.productId, quantity: item.quantity })),
        notes: [`Payment method: ${paymentMethod}`, notes].filter(Boolean).join('\n'),
      })));
      localStorage.removeItem(storageKey);
      navigate('/orders');
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Could not submit the list. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <button type="button" onClick={() => navigate('/products')} style={{ display: 'flex', alignItems: 'center', gap: 8, border: 'none', background: 'none', color: '#7c3aed', padding: 0, marginBottom: 20, fontWeight: 600 }}>
        <ArrowLeft size={17} /> Back to catalog
      </button>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 6 }}>Checkout</h1>
          <p style={{ color: '#6b7280', margin: 0 }}>{list.length} product{list.length === 1 ? '' : 's'} from {factoryCount} factor{factoryCount === 1 ? 'y' : 'ies'}</p>
        </div>
        <ShoppingCart size={28} color="#7c3aed" />
      </div>

      {error && <div style={{ background: '#fef2f2', color: '#dc2626', padding: 12, borderRadius: 10, marginBottom: 16 }}>{error}</div>}

      {!list.length ? (
        <div style={{ background: '#fff', border: '1px solid #e9d5ff', borderRadius: 16, padding: 40, textAlign: 'center', color: '#6b7280' }}>
          Your shopping list is empty. <button type="button" onClick={() => navigate('/products')} style={{ border: 'none', background: 'none', color: '#7c3aed', fontWeight: 600 }}>Browse catalog</button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20, alignItems: 'start' }}>
          <div style={{ background: '#fff', border: '1px solid #e9d5ff', borderRadius: 16, padding: 20 }}>
            {list.map((item) => (
              <div key={item.productId} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 0', borderBottom: '1px solid #f3e8ff', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 180 }}>
                  <strong>{item.name}</strong>
                  <div style={{ color: '#6b7280', fontSize: 12, marginTop: 4 }}>{item.tenantName} · R{item.price.toFixed(2)} per {item.unit}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button type="button" aria-label={`Decrease ${item.name} quantity`} onClick={() => updateQuantity(item.productId, item.quantity - 1)} style={{ border: '1px solid #e9d5ff', background: '#fff', borderRadius: 8, padding: 5 }}><Minus size={14} /></button>
                  <span style={{ minWidth: 24, textAlign: 'center' }}>{item.quantity}</span>
                  <button type="button" aria-label={`Increase ${item.name} quantity`} onClick={() => updateQuantity(item.productId, item.quantity + 1)} style={{ border: '1px solid #e9d5ff', background: '#fff', borderRadius: 8, padding: 5 }}><Plus size={14} /></button>
                </div>
                <strong style={{ minWidth: 90, textAlign: 'right', color: '#7c3aed' }}>R{(item.price * item.quantity).toFixed(2)}</strong>
                <button type="button" aria-label={`Remove ${item.name}`} onClick={() => updateQuantity(item.productId, 0)} style={{ border: 'none', background: 'none', color: '#9ca3af' }}><X size={16} /></button>
              </div>
            ))}
          </div>

          <div style={{ background: '#fff', border: '1px solid #e9d5ff', borderRadius: 16, padding: 20 }}>
            <h2 style={{ fontSize: 17, margin: '0 0 16px' }}>Order summary</h2>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 18, fontSize: 18, fontWeight: 700 }}><span>Total</span><span style={{ color: '#7c3aed' }}>R{total.toFixed(2)}</span></div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Payment method</label>
            <select required value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 10, border: '1.5px solid #e9d5ff', fontSize: 14, marginBottom: 14, background: '#fff' }}>
              <option value="eft">EFT / Bank transfer</option>
              <option value="card">Card payment</option>
              <option value="cash_on_delivery">Cash on delivery</option>
              <option value="mobile_payment">Mobile payment</option>
            </select>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Notes</label>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add delivery or order notes" rows={4} style={{ width: '100%', boxSizing: 'border-box', resize: 'vertical', padding: 10, borderRadius: 10, border: '1.5px solid #e9d5ff', fontSize: 14, marginBottom: 14 }} />
            <button type="button" onClick={submitOrders} disabled={submitting} style={{ width: '100%', padding: 13, border: 'none', borderRadius: 11, background: 'linear-gradient(135deg, #a855f7, #ec4899)', color: '#fff', fontWeight: 700, opacity: submitting ? 0.7 : 1 }}>{submitting ? 'Submitting...' : 'Submit order'}</button>
          </div>
        </div>
      )}
    </div>
  );
}
