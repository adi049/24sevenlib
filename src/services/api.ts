import supabase from '../lib/supabase';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function getAuthHeaders() {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  } catch {
    return { 'Content-Type': 'application/json' };
  }
}

async function apiRequest<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = await getAuthHeaders();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  const fullUrl = url.startsWith('http') ? url : `${API_BASE}${url}`;
  try {
    const res = await fetch(fullUrl, {
      ...options,
      headers: { ...headers, ...(options.headers || {}) },
      signal: controller.signal,
    });
    const text = await res.text();
    let json: any;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      throw new Error(`Unexpected response from ${url}`);
    }
    if (!res.ok) {
      throw new Error(json.error || `Request failed (${res.status})`);
    }
    return json as T;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(`Request to ${url} timed out. Check backend connection.`);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export const dashboardService = {
  getOverview: () => apiRequest('/api/dashboard'),
};

export const memberService = {
  list: () => apiRequest('/api/members'),
  create: (payload: any) => apiRequest('/api/members', { method: 'POST', body: JSON.stringify(payload) }),
  update: (payload: any) => apiRequest('/api/members', { method: 'PUT', body: JSON.stringify(payload) }),
  remove: (id: number) => apiRequest('/api/members', { method: 'DELETE', body: JSON.stringify({ id }) }),
};

export const planService = {
  list: () => apiRequest('/api/plans'),
  create: (payload: any) => apiRequest('/api/plans', { method: 'POST', body: JSON.stringify(payload) }),
  update: (payload: any) => apiRequest('/api/plans', { method: 'PUT', body: JSON.stringify(payload) }),
};

export const membershipService = {
  list: () => apiRequest('/api/memberships'),
  enrollOrRenew: (payload: any) => apiRequest('/api/memberships', { method: 'POST', body: JSON.stringify(payload) }),
  update: (payload: any) => apiRequest('/api/memberships', { method: 'PUT', body: JSON.stringify(payload) }),
};

export const paymentService = {
  list: () => apiRequest('/api/payments'),
  record: (payload: any) => apiRequest('/api/payments', { method: 'POST', body: JSON.stringify(payload) }),
};

export const lockerService = {
  list: () => apiRequest('/api/lockers'),
  createLocker: (payload: any) =>
    apiRequest('/api/lockers', { method: 'POST', body: JSON.stringify({ action: 'create_locker', ...payload }) }),
  allocate: (payload: any) =>
    apiRequest('/api/lockers', { method: 'POST', body: JSON.stringify({ action: 'allocate', ...payload }) }),
  release: (allocation_id: number) =>
    apiRequest('/api/lockers', { method: 'PUT', body: JSON.stringify({ action: 'release', allocation_id }) }),
  setLockerStatus: (locker_id: number, status: string) =>
    apiRequest('/api/lockers', { method: 'PUT', body: JSON.stringify({ locker_id, status }) }),
};

export const seatService = {
  list: () => apiRequest('/api/seats'),
  create: (payload: any) => apiRequest('/api/seats', { method: 'POST', body: JSON.stringify(payload) }),
  setStatus: (id: number, status: string) =>
    apiRequest('/api/seats', { method: 'PUT', body: JSON.stringify({ id, status }) }),
};

export const attendanceService = {
  list: () => apiRequest('/api/attendance'),
  checkIn: (payload: any) => apiRequest('/api/attendance', { method: 'POST', body: JSON.stringify(payload) }),
  checkOut: (id: number) => apiRequest('/api/attendance', { method: 'PUT', body: JSON.stringify({ id }) }),
};

export const notificationService = {
  list: () => apiRequest('/api/notifications'),
  send: (payload: any) => apiRequest('/api/notifications', { method: 'POST', body: JSON.stringify(payload) }),
  runDueReminders: (channels: string[]) =>
    apiRequest('/api/notifications', { method: 'POST', body: JSON.stringify({ action: 'run_due_reminders', channels }) }),
  markRead: (id: number) => apiRequest('/api/notifications', { method: 'PUT', body: JSON.stringify({ id }) }),
  markAllRead: () => apiRequest('/api/notifications', { method: 'PUT', body: JSON.stringify({ mark_all_read: true }) }),
};

export const settingsService = {
  getAll: () => apiRequest('/api/settings'),
  syncProfile: () => apiRequest('/api/settings', { method: 'POST', body: JSON.stringify({ action: 'sync_profile' }) }),
  updateIntegration: (payload: any) =>
    apiRequest('/api/settings', { method: 'PUT', body: JSON.stringify({ type: 'integration', ...payload }) }),
  updateUserRole: (payload: any) =>
    apiRequest('/api/settings', { method: 'PUT', body: JSON.stringify({ type: 'user_role', ...payload }) }),
};

export const uploadService = {
  uploadFile: (file: File, folder = 'general'): Promise<{ url: string; path: string }> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const result = String(reader.result || '');
          const base64 = result.split(',')[1];
          const resp = await apiRequest<{ url: string; path: string }>('/api/upload', {
            method: 'POST',
            body: JSON.stringify({
              fileName: file.name,
              fileBase64: base64,
              contentType: file.type || 'application/octet-stream',
              folder,
            }),
          });
          resolve(resp);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    }),
};
