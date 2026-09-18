import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('stovko_token');
  const tenantId = localStorage.getItem('stovko_tenant_id');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (tenantId) config.headers['X-Tenant-ID'] = tenantId;
  return config;
});

let isRefreshing = false;
let failedQueue: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) prom.reject(error);
    else prom.resolve(token);
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    if (err.response?.status === 401 && !original._retry) {
      const refresh = localStorage.getItem('stovko_refresh');
      if (!refresh) {
        localStorage.clear();
        window.location.href = '/login';
        return Promise.reject(err);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            original.headers.Authorization = `Bearer ${token}`;
            return api(original);
          })
          .catch((e) => Promise.reject(e));
      }

      original._retry = true;
      isRefreshing = true;

      try {
        const { data } = await axios.post(
          `${api.defaults.baseURL}/auth/refresh`,
          { refresh_token: refresh }
        );
        localStorage.setItem('stovko_token', data.access_token);
        localStorage.setItem('stovko_refresh', data.refresh_token);
        processQueue(null, data.access_token);
        original.headers.Authorization = `Bearer ${data.access_token}`;
        return api(original);
      } catch (refreshError) {
        processQueue(refreshError, null);
        localStorage.clear();
        window.location.href = '/login';
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }
    // Organisation suspended while session active — force logout
    const detail = err.response?.data?.detail;
    if (
      err.response?.status === 403 &&
      typeof detail === 'string' &&
      detail.toLowerCase().includes('suspended') &&
      !window.location.pathname.includes('/login')
    ) {
      localStorage.clear();
      sessionStorage.setItem('stovko_suspend_msg', detail);
      window.location.href = '/login';
      return Promise.reject(err);
    }

    return Promise.reject(err);
  }
);

export default api;

export const authApi = {
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),
  register: (data: { email: string; password: string; full_name: string; phone?: string }) =>
    api.post('/auth/register', data),
  setupAdmin: (email: string, password: string, fullName: string) =>
    api.post('/auth/setup-admin', { email, password, full_name: fullName }),
  forgotPassword: (email: string) =>
    api.post('/auth/forgot-password', { email }),
  verifyEmail: (token: string) =>
    api.post('/auth/verify-email', { token }),
  resendVerification: (email: string) =>
    api.post('/auth/resend-verification', { email }),
  me: () => api.get('/auth/me'),
  updateProfile: (data: { full_name?: string; phone?: string }) =>
    api.patch('/auth/me', data),
  refresh: (refresh_token: string) =>
    api.post('/auth/refresh', { refresh_token }),
};

export const tenantsApi = {
  list: (params?: { type?: string; status?: string }) =>
    api.get('/tenants', { params }),
  create: (data: any) => api.post('/tenants', data),
  update: (id: string, data: any) => api.patch(`/tenants/${id}`, data),
  remove: (id: string) => api.delete(`/tenants/${id}`),
};

export const notificationsApi = {
  list: (params?: { limit?: number }) => api.get('/notifications', { params }),
  send: (data: { title: string; message: string; tenant_id?: string | null; emergency?: boolean; type?: string }) =>
    api.post('/notifications/send', data),
  markRead: (id: string) => api.patch(`/notifications/${id}/read`),
};

export const productsApi = {
  list: (params?: { tenant_id?: string; search?: string }) =>
    api.get('/products', { params }),
  create: (data: any) => api.post('/products', data),
  uploadImage: (id: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post(`/products/${id}/image`, formData);
  },
  importCsv: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/products/import-csv', formData);
  },
  update: (id: string, data: any) => api.patch(`/products/${id}`, data),
};

export const inventoryApi = {
  list: () => api.get('/inventory'),
  adjust: (
    productId: string,
    data: { quantity: number; movement_type?: 'in' | 'out' | 'adjustment'; notes?: string }
  ) => api.post(`/inventory/${productId}/adjust`, data),
};

export const ordersApi = {
  list: (params?: any) => api.get('/orders', { params }),
  create: (data: any) => api.post('/orders', data),
  requestDelivery: (id: string, notes?: string) => api.post(`/orders/${id}/delivery-request`, { notes }),
  updateDeliveryStatus: (id: string, status: string, notes?: string) => api.patch(`/orders/${id}/delivery-status`, { status, notes }),
  updateStatus: (id: string, status: string) =>
    api.patch(`/orders/${id}/status`, { status }),
  clear: (id: string) => api.delete(`/orders/${id}`),
};

export const dashboardApi = {
  stats: () => api.get('/dashboard/stats'),
};
