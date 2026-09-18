import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useSearch } from '../lib/search';
import {
  LayoutDashboard, Package, ShoppingCart, Building2,
  Truck, Settings, LogOut, Bell, Search, ChevronDown,
  ClipboardList, Warehouse
} from 'lucide-react';
import { useState, useEffect } from 'react';

const navByRole: Record<string, { to: string; icon: any; label: string }[]> = {
  admin: [
    { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/tenants', icon: Building2, label: 'Organizations' },
    { to: '/settings', icon: Settings, label: 'Settings' },
  ],
  business: [
    { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/inventory', icon: Warehouse, label: 'Inventory' },
    { to: '/orders', icon: ShoppingCart, label: 'Orders' },
    { to: '/products', icon: Package, label: 'Catalog' },
    { to: '/settings', icon: Settings, label: 'Settings' },
  ],
  factory: [
    { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/products', icon: Package, label: 'Products' },
    { to: '/orders', icon: ClipboardList, label: 'Orders' },
    { to: '/settings', icon: Settings, label: 'Settings' },
  ],
  delivery: [
    { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/orders', icon: Truck, label: 'Deliveries' },
    { to: '/settings', icon: Settings, label: 'Settings' },
  ],
};

export default function AppLayout() {
  const { user, currentTenant, tenants, logout, switchTenant } = useAuth();
  const { query, setQuery } = useSearch();
  const location = useLocation();
  const [showTenantMenu, setShowTenantMenu] = useState(false);

  useEffect(() => {
    const theme = localStorage.getItem('stovko_theme') || 'light';
    document.documentElement.setAttribute('data-theme', theme);
  }, []);

  // Clear search when navigating between pages so filters stay relevant
  useEffect(() => {
    setQuery('');
  }, [location.pathname, setQuery]);

  const roleKey = user?.is_superadmin && !currentTenant
    ? 'admin'
    : (currentTenant?.type || 'business');

  const nav = navByRole[roleKey] || navByRole.business;

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg, #faf5ff)' }}>
      <aside style={{
        width: 260, background: 'var(--sidebar-bg, #fff)', borderRight: '1px solid var(--border, #e9d5ff)',
        display: 'flex', flexDirection: 'column', position: 'sticky', top: 0, height: '100vh',
      }}>
        <div style={{ padding: '24px 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: 'linear-gradient(135deg, #a855f7, #ec4899)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Package color="#fff" size={20} />
          </div>
          <span style={{ fontSize: 22, fontWeight: 700, background: 'linear-gradient(135deg, #a855f7, #ec4899)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            stock'O
          </span>
        </div>

        <nav style={{ flex: 1, padding: '8px 12px' }}>
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              style={({ isActive }) => ({
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '12px 16px', borderRadius: 12, marginBottom: 4,
                fontSize: 14, fontWeight: 500, transition: 'all 0.15s',
                background: isActive ? 'linear-gradient(135deg, #a855f7, #c084fc)' : 'transparent',
                color: isActive ? '#fff' : '#4b5563',
              })}
            >
              <item.icon size={18} />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div style={{ padding: 16, borderTop: '1px solid var(--border, #e9d5ff)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: '50%',
              background: 'linear-gradient(135deg, #a855f7, #ec4899)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff', fontWeight: 600, fontSize: 14,
            }}>
              {user?.full_name?.charAt(0) || 'U'}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.full_name}
              </div>
              <div style={{ fontSize: 11, color: '#9ca3af' }}>
                {user?.is_superadmin && !currentTenant ? 'Administrator' : currentTenant?.name}
              </div>
            </div>
            <button onClick={logout} title="Logout" style={{ background: 'none', border: 'none', color: '#9ca3af' }}>
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <header style={{
          height: 64, background: 'var(--sidebar-bg, #fff)', borderBottom: '1px solid var(--border, #e9d5ff)',
          display: 'flex', alignItems: 'center', padding: '0 28px', gap: 16,
        }}>
          <div style={{
            flex: 1, maxWidth: 420, display: 'flex', alignItems: 'center', gap: 10,
            background: 'var(--bg, #faf5ff)', borderRadius: 12, padding: '8px 14px',
          }}>
            <Search size={16} color="#9ca3af" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                location.pathname.includes('/inventory') ? 'Search inventory by name or SKU...'
                : location.pathname.includes('/products') ? 'Search products by name or SKU...'
                : location.pathname.includes('/orders') ? 'Search orders by number, status, or customer...'
                : location.pathname.includes('/tenants') ? 'Search organizations by name, type, or city...'
                : location.pathname.includes('/dashboard')
                  ? (roleKey === 'admin' ? 'Search organisations...' : 'Search recent orders...')
                : location.pathname.includes('/settings') ? 'Search settings...'
                : 'Search anything...'
              }
              style={{ border: 'none', background: 'transparent', outline: 'none', flex: 1, fontSize: 14, color: 'var(--text, #1f2937)' }}
            />
          </div>
          <div style={{ flex: 1 }} />
          <button style={{ background: 'none', border: 'none', position: 'relative', color: '#6b7280' }}>
            <Bell size={20} />
            <span style={{
              position: 'absolute', top: -4, right: -4, width: 16, height: 16,
              background: '#ef4444', borderRadius: '50%', fontSize: 10, color: '#fff',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>3</span>
          </button>

          {tenants.length > 1 && (
            <div style={{ position: 'relative' }}>
              <button
                onClick={() => setShowTenantMenu(!showTenantMenu)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px',
                  borderRadius: 10, border: '1px solid #e9d5ff', background: '#fff', fontSize: 13,
                }}
              >
                {currentTenant?.name || 'Select org'}
                <ChevronDown size={14} />
              </button>
              {showTenantMenu && (
                <div style={{
                  position: 'absolute', right: 0, top: 40, background: '#fff',
                  borderRadius: 12, boxShadow: '0 10px 40px rgba(0,0,0,0.12)',
                  border: '1px solid #e9d5ff', minWidth: 200, zIndex: 50,
                }}>
                  {tenants.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => { switchTenant(t); setShowTenantMenu(false); }}
                      style={{
                        display: 'block', width: '100%', textAlign: 'left', padding: '10px 16px',
                        border: 'none', background: t.id === currentTenant?.id ? '#faf5ff' : 'transparent',
                        fontSize: 13, cursor: 'pointer',
                      }}
                    >
                      {t.name} <span style={{ color: '#9ca3af', fontSize: 11 }}>({t.type})</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              width: 36, height: 36, borderRadius: '50%',
              background: 'linear-gradient(135deg, #a855f7, #ec4899)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff', fontWeight: 600, fontSize: 14,
            }}>
              {user?.full_name?.charAt(0)}
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{user?.full_name}</div>
              <div style={{ fontSize: 11, color: '#9ca3af' }}>
                {user?.is_superadmin ? 'Administrator' : currentTenant?.role || ''}
              </div>
            </div>
          </div>
        </header>

        <main style={{ flex: 1, padding: 28, overflow: 'auto' }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
