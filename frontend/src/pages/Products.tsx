import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { productsApi, tenantsApi } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useSearch } from '../lib/search';
import { FileUp, Minus, Package, Plus, ShoppingCart, X } from 'lucide-react';

type ListItem = {
  productId: string;
  name: string;
  tenantId: string;
  tenantName: string;
  unit: string;
  price: number;
  quantity: number;
};

export default function Products() {
  const { currentTenant } = useAuth();
  const navigate = useNavigate();
  const { query } = useSearch();
  const [products, setProducts] = useState<any[]>([]);
  const [factories, setFactories] = useState<any[]>([]);
  const [factoryId, setFactoryId] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [list, setList] = useState<ListItem[]>([]);
  const [listLoaded, setListLoaded] = useState(false);
  const [showListModal, setShowListModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', sku: '', unit: 'piece', base_price: 0, initial_stock: 0, description: '' });
  const [productImage, setProductImage] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState('');
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isFactory = currentTenant?.type === 'factory';
  const isBusiness = currentTenant?.type === 'business';

  const load = () => {
    setLoading(true);
    productsApi.list({ tenant_id: factoryId || undefined, search: (query || '').trim() || undefined })
      .then((r) => setProducts(r.data)).catch(console.error).finally(() => setLoading(false));
  };
  useEffect(() => {
    setListLoaded(false);
    if (isBusiness) {
      tenantsApi.list({ type: 'factory', status: 'active' }).then((r) => setFactories(r.data)).catch(console.error);
      const saved = localStorage.getItem(`stovko_shopping_list_${currentTenant?.id}`);
      setList(saved ? JSON.parse(saved) : []);
    }
    setListLoaded(true);
  }, [isBusiness, currentTenant?.id]);
  useEffect(load, [factoryId, query]);
  useEffect(() => {
    if (listLoaded && isBusiness && currentTenant?.id) {
      localStorage.setItem(`stovko_shopping_list_${currentTenant.id}`, JSON.stringify(list));
    }
  }, [list, listLoaded, isBusiness, currentTenant?.id]);

  const setQuantity = (productId: string, quantity: number) => {
    setQuantities({ ...quantities, [productId]: Math.max(1, quantity) });
  };

  const addToList = (product: any) => {
    const quantity = quantities[product.id] || 1;
    setList((current) => {
      const existing = current.find((item) => item.productId === product.id);
      if (existing) {
        return current.map((item) => item.productId === product.id
          ? { ...item, quantity: item.quantity + quantity }
          : item);
      }
      return [...current, {
        productId: product.id,
        name: product.name,
        tenantId: product.tenant_id,
        tenantName: product.tenant_name || 'Factory',
        unit: product.unit,
        price: Number(product.base_price),
        quantity,
      }];
    });
    setQuantities({ ...quantities, [product.id]: 1 });
  };

  const updateListQuantity = (productId: string, quantity: number) => {
    if (quantity < 1) {
      setList(list.filter((item) => item.productId !== productId));
      return;
    }
    setList(list.map((item) => item.productId === productId ? { ...item, quantity } : item));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const response = await productsApi.create({ ...form, base_price: Number(form.base_price), initial_stock: Number(form.initial_stock) });
      if (productImage) await productsApi.uploadImage(response.data.id, productImage);
      setShowForm(false);
      setProductImage(null);
      load();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleImport = async (file?: File) => {
    if (!file) return;
    setImporting(true);
    setImportMessage('');
    setImportError('');
    try {
      const response = await productsApi.importCsv(file);
      setImportMessage(response.data.message);
      load();
    } catch (err: any) {
      const detail = err.response?.data?.detail;
      const errors = detail?.errors;
      let message = 'Could not import the CSV file.';
      if (errors) message = errors.join(' ');
      else if (typeof detail === 'string') message = detail;
      setImportError(message);
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const downloadTemplate = () => {
    const csv = 'name,sku,unit,base_price,cost_price,initial_stock,barcode,description\nWireless Headphones,WH-100,piece,450,300,200,,Over-ear headphones\n';
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'stovko-products-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700 }}>{isFactory ? 'My Products' : 'Product Catalog'}</h1>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {isBusiness && (
            <button
              type="button"
              onClick={() => setShowListModal(true)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px',
                borderRadius: 12, border: '1.5px solid #e9d5ff', background: '#fff',
                color: '#7c3aed', fontWeight: 600, fontSize: 14, position: 'relative',
              }}
            >
              <ShoppingCart size={16} />
              View list
              {list.length > 0 && (
                <span style={{
                  marginLeft: 4, minWidth: 20, height: 20, borderRadius: 999,
                  background: 'linear-gradient(135deg, #a855f7, #ec4899)', color: '#fff',
                  fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  padding: '0 6px',
                }}>{list.length}</span>
              )}
            </button>
          )}
          {isFactory && (
            <>
              <input ref={fileInputRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => handleImport(e.target.files?.[0])} />
              <button type="button" onClick={() => fileInputRef.current?.click()} disabled={importing} style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px',
                borderRadius: 12, border: '1px solid #e9d5ff', background: '#fff', color: '#7c3aed', fontWeight: 600, fontSize: 14,
              }}>
                <FileUp size={16} /> {importing ? 'Importing...' : 'Upload CSV'}
              </button>
              <button type="button" onClick={() => setShowForm(true)} style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '10px 18px',
                borderRadius: 12, border: 'none', background: 'linear-gradient(135deg, #a855f7, #ec4899)',
                color: '#fff', fontWeight: 600, fontSize: 14,
              }}>
                <Plus size={16} /> Add Product
              </button>
            </>
          )}
        </div>
      </div>

      {isFactory && (
        <div style={{ marginBottom: 20, padding: '12px 16px', background: '#fff', border: '1px solid #e9d5ff', borderRadius: 12, fontSize: 13, color: '#6b7280' }}>
          <span>Upload a CSV with columns: <strong>name, sku, unit, base_price, cost_price, initial_stock, barcode, description</strong>.</span>
          <button type="button" onClick={downloadTemplate} style={{ marginLeft: 8, border: 'none', background: 'none', color: '#7c3aed', fontWeight: 600 }}>Download template</button>
        </div>
      )}

      {importMessage && <div style={{ background: '#ecfdf5', color: '#047857', padding: 12, borderRadius: 10, marginBottom: 16, fontSize: 14 }}>{importMessage}</div>}
      {importError && <div style={{ background: '#fef2f2', color: '#dc2626', padding: 12, borderRadius: 10, marginBottom: 16, fontSize: 14 }}>{importError}</div>}

      {isBusiness && (
        <div style={{ display: 'flex', gap: 12, marginBottom: 24, flexWrap: 'wrap' }}>
          <select value={factoryId} onChange={(e) => setFactoryId(e.target.value)} style={{ flex: '0 1 240px', padding: '11px 14px', borderRadius: 12, border: '1.5px solid #e9d5ff', fontSize: 14, background: '#fff' }}>
            <option value="">All registered factories</option>
            {factories.map((factory) => <option key={factory.id} value={factory.id}>{factory.name}</option>)}
          </select>
        </div>
      )}

      {isBusiness && showListModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(17, 24, 39, 0.45)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ width: '100%', maxWidth: 560, maxHeight: '85vh', overflow: 'auto', background: '#fff', borderRadius: 18, border: '1px solid #e9d5ff', boxShadow: '0 24px 60px rgba(0,0,0,0.2)', padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 18 }}>
                <ShoppingCart size={20} color="#7c3aed" /> Shopping list ({list.length})
              </div>
              <button type="button" onClick={() => setShowListModal(false)} style={{ background: 'none', border: 'none', color: '#6b7280' }}><X size={20} /></button>
            </div>

            {list.length === 0 ? (
              <p style={{ color: '#9ca3af', textAlign: 'center', padding: '28px 0' }}>Your shopping list is empty. Add products from the catalog.</p>
            ) : (
              <>
                {list.map((item) => (
                  <div key={item.productId} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: '1px solid #f3e8ff', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <strong>{item.name}</strong>
                      <div style={{ fontSize: 12, color: '#6b7280' }}>{item.tenantName}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button type="button" aria-label={`Decrease ${item.name} quantity`} onClick={() => updateListQuantity(item.productId, item.quantity - 1)} style={{ border: '1px solid #e9d5ff', background: '#fff', borderRadius: 8, padding: 5 }}><Minus size={14} /></button>
                      <span style={{ minWidth: 24, textAlign: 'center' }}>{item.quantity}</span>
                      <button type="button" aria-label={`Increase ${item.name} quantity`} onClick={() => updateListQuantity(item.productId, item.quantity + 1)} style={{ border: '1px solid #e9d5ff', background: '#fff', borderRadius: 8, padding: 5 }}><Plus size={14} /></button>
                    </div>
                    <strong style={{ color: '#7c3aed' }}>R{(item.price * item.quantity).toFixed(2)}</strong>
                    <button type="button" aria-label={`Remove ${item.name} from list`} onClick={() => updateListQuantity(item.productId, 0)} style={{ border: 'none', background: 'none', color: '#9ca3af' }}><X size={16} /></button>
                  </div>
                ))}
                <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid #e9d5ff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>
                    Total:{' '}
                    <span style={{ color: '#7c3aed' }}>
                      R{list.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setShowListModal(false); navigate('/checkout'); }}
                    disabled={list.length === 0}
                    style={{
                      padding: '11px 18px', border: 'none', borderRadius: 12,
                      background: 'linear-gradient(135deg, #a855f7, #ec4899)',
                      color: '#fff', fontWeight: 600, fontSize: 14,
                    }}
                  >
                    Submit list
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {showForm && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <form onSubmit={handleCreate} style={{ background: '#fff', borderRadius: 20, padding: 32, width: 420 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
              <h2 style={{ fontSize: 18, fontWeight: 600 }}>New Product</h2>
              <button type="button" onClick={() => setShowForm(false)} style={{ background: 'none', border: 'none' }}><X size={20} /></button>
            </div>
            {['name', 'sku', 'unit', 'base_price', 'initial_stock', 'description'].map((k) => (
              <div key={k} style={{ marginBottom: 14 }}>
                <label style={{ fontSize: 13, fontWeight: 500, display: 'block', marginBottom: 4, textTransform: 'capitalize' }}>{k.replace('_', ' ')}</label>
                <input
                  type={k.includes('price') || k.includes('stock') ? 'number' : 'text'}
                  required={k === 'name'}
                  value={(form as any)[k]}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid #e9d5ff', fontSize: 14 }}
                />
              </div>
            ))}
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 13, fontWeight: 500, display: 'block', marginBottom: 4 }}>Product image</label>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setProductImage(e.target.files?.[0] || null)} style={{ width: '100%', fontSize: 14 }} />
              <div style={{ color: '#9ca3af', fontSize: 12, marginTop: 4 }}>JPG, PNG, or WebP up to 5 MB</div>
            </div>
            <button type="submit" disabled={saving} style={{
              width: '100%', padding: 12, borderRadius: 12, border: 'none',
              background: 'linear-gradient(135deg, #a855f7, #ec4899)', color: '#fff', fontWeight: 600,
            }}>{saving ? 'Saving...' : 'Create Product'}</button>
          </form>
        </div>
      )}

      {loading ? <p style={{ color: '#9ca3af' }}>Loading...</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
          {products.map((product) => (
            <div key={product.id} style={{
              background: '#fff', borderRadius: 16, padding: 20, border: '1px solid #f3e8ff',
              boxShadow: '0 4px 16px rgba(168,85,247,0.05)',
            }}>
              <div style={{
                width: '100%', height: 150, borderRadius: 12, background: '#f3e8ff',
                display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12, overflow: 'hidden',
              }}>
                {product.image_url ? <img src={product.image_url} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Package size={30} color="#a855f7" />}
              </div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>{product.name}</div>
              <div style={{ fontSize: 12, color: '#9ca3af', marginBottom: 8 }}>{product.sku || 'No SKU'}</div>
              {isBusiness && <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 12 }}>{product.tenant_name || 'Registered factory'}</div>}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700, color: '#7c3aed' }}>R{Number(product.base_price).toFixed(2)}</span>
                <span style={{ fontSize: 12, color: '#6b7280' }}>Stock: {product.available_quantity ?? '—'}</span>
              </div>
              {isBusiness && <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 16 }}>
                <button type="button" aria-label={`Decrease ${product.name} quantity`} onClick={() => setQuantity(product.id, (quantities[product.id] || 1) - 1)} style={{ border: '1px solid #e9d5ff', background: '#fff', borderRadius: 8, padding: 7 }}><Minus size={15} /></button>
                <span style={{ minWidth: 24, textAlign: 'center' }}>{quantities[product.id] || 1}</span>
                <button type="button" aria-label={`Increase ${product.name} quantity`} onClick={() => setQuantity(product.id, (quantities[product.id] || 1) + 1)} style={{ border: '1px solid #e9d5ff', background: '#fff', borderRadius: 8, padding: 7 }}><Plus size={15} /></button>
                <button type="button" onClick={() => addToList(product)} style={{ flex: 1, padding: '9px 10px', border: 'none', borderRadius: 9, background: '#f3e8ff', color: '#7c3aed', fontWeight: 600, fontSize: 13 }}>Add to list</button>
              </div>}
            </div>
          ))}
          {products.length === 0 && <p style={{ color: '#9ca3af' }}>No products yet.</p>}
        </div>
      )}
    </div>
  );
}
