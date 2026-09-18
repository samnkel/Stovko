import { useEffect, useMemo, useState } from 'react';
import { inventoryApi } from '../lib/api';
import { useSearch } from '../lib/search';
import { AlertTriangle, Package, Minus } from 'lucide-react';

export default function Inventory() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { query } = useSearch();
  const [adjustingId, setAdjustingId] = useState<string | null>(null);

  const search = (query || '').trim();

  const load = () => {
    setLoading(true);
    inventoryApi
      .list()
      .then((r) => setItems(Array.isArray(r.data) ? r.data : []))
      .catch((err) => {
        console.error(err);
        setItems([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const name = String(item.product_name ?? '').toLowerCase();
      const sku = String(item.product_sku ?? '').toLowerCase();
      const id = String(item.product_id ?? '').toLowerCase();
      return name.includes(q) || sku.includes(q) || id.includes(q);
    });
  }, [items, search]);

  const handleMinus = async (item: any) => {
    const qty = Number(item.current_quantity);
    if (qty <= 0) {
      alert('Stock is already at zero');
      return;
    }
    if (!window.confirm(`Remove 1 unit of "${item.product_name}" from inventory?`)) return;
    setAdjustingId(item.id);
    try {
      await inventoryApi.adjust(item.product_id, {
        quantity: 1,
        movement_type: 'out',
        notes: 'Sold / manual stock out',
      });
      load();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Could not update stock');
    } finally {
      setAdjustingId(null);
    }
  };

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 24, color: 'var(--text, #1f2937)' }}>
        Inventory
      </h1>

      {loading ? (
        <p style={{ color: '#9ca3af' }}>Loading...</p>
      ) : (
        <div
          style={{
            background: 'var(--card-bg, #fff)',
            borderRadius: 16,
            border: '1px solid var(--border, #f3e8ff)',
            overflow: 'hidden',
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--table-header-bg, #faf5ff)', textAlign: 'left' }}>
                <th style={{ padding: '12px 16px', color: '#6b7280' }}>Product</th>
                <th style={{ padding: '12px 16px', color: '#6b7280' }}>SKU</th>
                <th style={{ padding: '12px 16px', color: '#6b7280' }}>Current Qty</th>
                <th style={{ padding: '12px 16px', color: '#6b7280' }}>Min Qty</th>
                <th style={{ padding: '12px 16px', color: '#6b7280' }}>Status</th>
                <th style={{ padding: '12px 16px', color: '#6b7280' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id} style={{ borderTop: '1px solid var(--border, #f3e8ff)' }}>
                  <td
                    style={{
                      padding: '14px 16px',
                      fontWeight: 500,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      color: 'var(--text, #1f2937)',
                    }}
                  >
                    <Package size={16} color="#a855f7" /> {item.product_name}
                  </td>
                  <td style={{ padding: '14px 16px' }}>{item.product_sku || '—'}</td>
                  <td style={{ padding: '14px 16px', fontWeight: 600 }}>{item.current_quantity}</td>
                  <td style={{ padding: '14px 16px' }}>{item.min_quantity}</td>
                  <td style={{ padding: '14px 16px' }}>
                    {item.is_low_stock ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          color: '#dc2626',
                          fontWeight: 500,
                        }}
                      >
                        <AlertTriangle size={14} /> Low stock
                      </span>
                    ) : (
                      <span style={{ color: '#059669' }}>OK</span>
                    )}
                  </td>
                  <td style={{ padding: '14px 16px' }}>
                    <button
                      type="button"
                      onClick={() => handleMinus(item)}
                      disabled={adjustingId === item.id || Number(item.current_quantity) <= 0}
                      title="Decrease stock by 1 (sold)"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '6px 12px',
                        borderRadius: 8,
                        border: '1px solid #fecaca',
                        background: Number(item.current_quantity) <= 0 ? '#f3f4f6' : '#fef2f2',
                        color: Number(item.current_quantity) <= 0 ? '#9ca3af' : '#b91c1c',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: Number(item.current_quantity) <= 0 ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <Minus size={14} />
                      {adjustingId === item.id ? '...' : 'Sell 1'}
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ padding: 40, textAlign: 'center', color: '#9ca3af', fontSize: 15 }}>
                    {search ? (
                      <>
                        <div style={{ fontWeight: 600, marginBottom: 6, color: 'var(--text, #374151)' }}>
                          Inventory does not exist
                        </div>
                        <div>No products matched &quot;{search}&quot;</div>
                      </>
                    ) : (
                      'No inventory items yet. Stock will appear when you receive orders or adjust inventory.'
                    )}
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
