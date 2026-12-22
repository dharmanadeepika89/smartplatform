const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'oh_auth_token';
const LANG_KEY = 'oh_selected_lang';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

function activeLang() {
  return localStorage.getItem(LANG_KEY) || 'en';
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new Error('Unable to reach the PathFinder backend API. Make sure the Flask API is running on port 5000 (run start.bat from the project root).');
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    let fallbackMsg = `Request failed (${res.status})`;
    if (!data && res.status >= 500) {
      fallbackMsg =
        'Unable to reach the PathFinder API on port 5000. Start the Flask API with start.bat from the project root and try again.';
    }
    const error = new Error((data && data.error) || fallbackMsg);
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
}

export const api = {
  health: () => apiRequest('/api/health'),
  getLanguages: () => apiRequest('/api/languages'),
  publicOverview: () => apiRequest('/api/public/overview'),

  // Auth
  register: (payload) => apiRequest('/api/auth/register', { method: 'POST', body: payload }),
  login: (payload) => apiRequest('/api/auth/login', { method: 'POST', body: payload }),
  googleSignIn: () => apiRequest('/api/auth/google', { method: 'POST' }),
  verifyEmail: (token) => apiRequest('/api/auth/verify-email', { method: 'POST', body: { token } }),
  sendVerification: () => apiRequest('/api/auth/send-verification', { method: 'POST' }),
  forgotPassword: (email) => apiRequest('/api/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (token, new_password) =>
    apiRequest('/api/auth/reset-password', { method: 'POST', body: { token, new_password } }),
  me: () => apiRequest('/api/auth/me'),

  // Profile
  getProfile: () => apiRequest('/api/profile'),
  updateProfile: (payload) => apiRequest('/api/profile', { method: 'PUT', body: payload }),

  // Dashboard
  dashboard: (lang = activeLang()) => apiRequest(`/api/dashboard?lang=${encodeURIComponent(lang)}`),

  // Opportunities
  listOpportunities: (params = {}) => {
    const qs = new URLSearchParams();
    qs.set('lang', params.lang || activeLang());
    Object.entries(params).forEach(([k, v]) => {
      if (k !== 'lang' && v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    return apiRequest(`/api/opportunities?${qs.toString()}`);
  },
  getOpportunity: (id, lang = activeLang()) =>
    apiRequest(`/api/opportunities/${encodeURIComponent(id)}?lang=${encodeURIComponent(lang)}`),
  reportOpportunity: (id, payload) =>
    apiRequest(`/api/opportunities/${encodeURIComponent(id)}/report`, { method: 'POST', body: payload }),
  verifyPreview: (payload) => apiRequest('/api/opportunities/verify-preview', { method: 'POST', body: payload }),

  // AI Recommendations
  recommendations: (category = 'All', lang = activeLang()) =>
    apiRequest(`/api/recommendations?category=${encodeURIComponent(category)}&lang=${encodeURIComponent(lang)}`),

  // Eligibility Checker
  eligibilityAll: (lang = activeLang()) => apiRequest(`/api/eligibility?lang=${encodeURIComponent(lang)}`),
  eligibilityCheck: (opportunityId, lang = activeLang()) =>
    apiRequest(`/api/eligibility/check?lang=${encodeURIComponent(lang)}`, { method: 'POST', body: { opportunity_id: opportunityId } }),

  // Skill Gap
  skillGap: ({ opportunityId = '', category = '' } = {}) => {
    const qs = new URLSearchParams();
    if (opportunityId) qs.set('opportunity_id', opportunityId);
    if (category) qs.set('category', category);
    return apiRequest(`/api/skill-gap?${qs.toString()}`);
  },
  markSkillLearned: (skill) => apiRequest('/api/skill-gap/mark-learned', { method: 'POST', body: { skill } }),

  // Saved
  getSaved: (lang = activeLang()) => apiRequest(`/api/saved?lang=${encodeURIComponent(lang)}`),
  saveOpportunity: (opportunityId, note = '') =>
    apiRequest('/api/saved', { method: 'POST', body: { opportunity_id: opportunityId, note } }),
  unsaveOpportunity: (opportunityId) =>
    apiRequest(`/api/saved/${encodeURIComponent(opportunityId)}`, { method: 'DELETE' }),

  // Applications
  getApplications: (lang = activeLang()) => apiRequest(`/api/applications?lang=${encodeURIComponent(lang)}`),
  createApplication: (payload) => apiRequest('/api/applications', { method: 'POST', body: payload }),
  updateApplication: (appId, payload) =>
    apiRequest(`/api/applications/${encodeURIComponent(appId)}`, { method: 'PATCH', body: payload }),
  deleteApplication: (appId) =>
    apiRequest(`/api/applications/${encodeURIComponent(appId)}`, { method: 'DELETE' }),

  // Notifications
  getNotifications: (lang = activeLang()) => apiRequest(`/api/notifications?lang=${encodeURIComponent(lang)}`),
  markNotificationRead: (id, isRead = true) =>
    apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'POST', body: { is_read: isRead } }),
  markAllNotificationsRead: () => apiRequest('/api/notifications/mark-all-read', { method: 'POST' }),
  sendEmailDigest: () => apiRequest('/api/notifications/send-email-digest', { method: 'POST' }),

  // Admin Dashboard APIs
  adminOverview: () => apiRequest('/api/admin/overview'),
  adminOpportunities: () => apiRequest('/api/admin/opportunities'),
  adminCreateOpportunity: (payload) => apiRequest('/api/admin/opportunities', { method: 'POST', body: payload }),
  adminUpdateOpportunity: (id, payload) => apiRequest(`/api/admin/opportunities/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  adminVerifyOpportunity: (id, isVerified) =>
    apiRequest(`/api/admin/opportunities/${encodeURIComponent(id)}/verify`, { method: 'POST', body: { is_verified_source: isVerified } }),
  adminDeleteOpportunity: (id) => apiRequest(`/api/admin/opportunities/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminArchiveExpired: () => apiRequest('/api/admin/opportunities/archive-expired', { method: 'POST' }),
  adminUsers: () => apiRequest('/api/admin/users'),
  adminUpdateUser: (id, payload) => apiRequest(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload }),
  adminReports: () => apiRequest('/api/admin/reports'),
  adminUpdateReport: (id, payload) => apiRequest(`/api/admin/reports/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload }),
  adminLanguages: () => apiRequest('/api/admin/languages'),
  adminAddLanguage: (payload) => apiRequest('/api/admin/languages', { method: 'POST', body: payload }),
  adminToggleLanguage: (code, enabled) =>
    apiRequest(`/api/admin/languages/${encodeURIComponent(code)}`, { method: 'PATCH', body: { enabled } }),

  // Resume Upload & Management (Authenticated, max 200 MB)
  getMyResumes: () => apiRequest('/api/resumes/me'),
  deleteResume: (resumeId) => apiRequest(`/api/resumes/${encodeURIComponent(resumeId)}`, { method: 'DELETE' }),
  uploadResume: (file, { scope = 'profile', opportunityId = '', onProgress } = {}) =>
    new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('scope', scope);
      if (opportunityId) formData.append('opportunity_id', opportunityId);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE}/api/resumes/upload`);
      const token = getStoredToken();
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && typeof onProgress === 'function') {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      };

      xhr.onload = () => {
        let data = null;
        try {
          data = JSON.parse(xhr.responseText);
        } catch {
          data = null;
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
        } else {
          const err = new Error((data && data.error) || `Upload failed (HTTP ${xhr.status}).`);
          err.status = xhr.status;
          reject(err);
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading resume. Please check your connection and retry.'));
      xhr.onabort = () => reject(new Error('Upload was cancelled.'));
      xhr.send(formData);
    }),

  fetchResumeBlob: async (resumeId, inline = true) => {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}/api/resumes/${encodeURIComponent(resumeId)}/download?inline=${inline ? '1' : '0'}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      let msg = `Unable to fetch resume (${res.status})`;
      try {
        const d = await res.json();
        if (d.error) msg = d.error;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return await res.blob();
  },
};

