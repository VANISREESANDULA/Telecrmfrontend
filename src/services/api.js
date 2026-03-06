import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

// Create axios instance
const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  login: (email, password) => api.post('/auth/login', { email, password }),
  register: (data) => api.post('/auth/register', data),
  getProfile: () => api.get('/auth/profile'),
  updateProfile: (data) => api.put('/auth/profile', data),
};

// Leads API
export const leadsAPI = {
  getAll: (params) => api.get('/leads', { params }),
  getById: (id) => api.get(`/leads/${id}`),
  create: (data) => api.post('/leads', data),
  update: (id, data) => api.put(`/leads/${id}`, data),
  updateStatus: (id, data) => api.patch(`/leads/${id}/status`, data),
  delete: (id) => api.delete(`/leads/${id}`),
  getStats: () => api.get('/leads/stats'),
  getHistory: (id) => api.get(`/leads/history/${id}`),
  importExcel: (formData) => api.post('/leads/import', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  getHistoryExport: (id) => api.get(`/leads/history/${id}/export`, { responseType: 'blob' }),
  getConverted: () => api.get('/leads/converted'),
  getReminders: () => api.get('/leads/reminders'),
  completeReminder: (id) => api.patch(`/leads/reminders/${id}/complete`),
  exportLeads: (params) => api.get('/leads/export', { params, responseType: 'blob' })
};

// Assignments API
export const assignmentsAPI = {
  assign: (data) => api.post('/assignments/assign', data),
  autoAssign: (lead_ids) => api.post('/assignments/auto-assign', { lead_ids }),
  reassign: () => api.post('/assignments/reassign'),
  getMyAssignments: (params) => api.get('/assignments/my-assignments', { params }),

  getAll: (params) => api.get('/assignments/all', { params }),
  exportExcel: (params) => api.get('/assignments/export', { params, responseType: 'blob' })
};

// Dashboard API
export const dashboardAPI = {
  getData: (params) => api.get('/dashboard', { params }),
};

// Users API
export const usersAPI = {
  getAll: (params) => api.get('/users', { params }),
  getById: (id) => api.get(`/users/${id}`),
  create: (data) => api.post('/users', data),
  update: (id, data) => api.put(`/users/${id}`, data),
  delete: (id) => api.delete(`/users/${id}`),
  changePassword: (id, data) => api.post(`/users/${id}/change-password`, data),
  getTelecallersWorkload: () => api.get('/users/telecallers/workload'),
  getActiveSalesAssociates: () => api.get('/users/sales-associates'),
  getHistory: (id) => api.get(`/users/${id}/history`),
  importUsers: (formData) => api.post('/users/import', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
};

// Automation API
export const automationAPI = {
  run: () => api.post('/automation/run'),
  deleteLeads: () => api.post('/automation/delete-leads'),
  reassignLeads: () => api.post('/automation/reassign-leads'),
  assignHotLeads: () => api.post('/automation/assign-hot-leads'),
};

export default api;
