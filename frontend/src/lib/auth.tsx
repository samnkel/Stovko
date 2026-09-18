import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authApi } from './api';

interface User {
  id: string;
  email: string;
  full_name: string;
  is_superadmin: boolean;
  avatar_url?: string;
}

interface Tenant {
  id: string;
  name: string;
  type: string;
  status: string;
  role?: string;
}

interface AuthState {
  user: User | null;
  tenants: Tenant[];
  currentTenant: Tenant | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  switchTenant: (tenant: Tenant) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [currentTenant, setCurrentTenant] = useState<Tenant | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('stovko_token'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const stored = localStorage.getItem('stovko_user');
    const storedTenant = localStorage.getItem('stovko_tenant');
    if (token && stored) {
      try {
        setUser(JSON.parse(stored));
        if (storedTenant) setCurrentTenant(JSON.parse(storedTenant));
        const storedTenants = localStorage.getItem('stovko_tenants');
        if (storedTenants) setTenants(JSON.parse(storedTenants));
      } catch {}
    }
    setLoading(false);
  }, []);

  const login = async (email: string, password: string) => {
    const { data } = await authApi.login(email, password);
    localStorage.setItem('stovko_token', data.access_token);
    localStorage.setItem('stovko_refresh', data.refresh_token);
    localStorage.setItem('stovko_user', JSON.stringify(data.user));
    localStorage.setItem('stovko_tenants', JSON.stringify(data.tenants));
    if (data.current_tenant) {
      localStorage.setItem('stovko_tenant', JSON.stringify(data.current_tenant));
      localStorage.setItem('stovko_tenant_id', data.current_tenant.id);
      setCurrentTenant(data.current_tenant);
    } else if (data.user.is_superadmin) {
      localStorage.removeItem('stovko_tenant_id');
      setCurrentTenant(null);
    }
    setToken(data.access_token);
    setUser(data.user);
    setTenants(data.tenants);
  };

  const logout = () => {
    localStorage.clear();
    setUser(null);
    setToken(null);
    setTenants([]);
    setCurrentTenant(null);
    window.location.href = '/login';
  };

  const switchTenant = (tenant: Tenant) => {
    localStorage.setItem('stovko_tenant', JSON.stringify(tenant));
    localStorage.setItem('stovko_tenant_id', tenant.id);
    setCurrentTenant(tenant);
    window.location.reload();
  };

  return (
    <AuthContext.Provider value={{ user, tenants, currentTenant, token, loading, login, logout, switchTenant }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
