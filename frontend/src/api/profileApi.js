import { apiRequest } from './client.js';

export const profileApi = {
  getSettings() {
    return apiRequest('/api/profile', { method: 'GET' });
  },
  updateInfo(payload) {
    return apiRequest('/api/profile/info', { method: 'PUT', body: payload });
  },
  updatePreferences(payload) {
    return apiRequest('/api/profile/preferences', { method: 'PUT', body: payload });
  },
  updateNotifications(payload) {
    return apiRequest('/api/profile/notifications', { method: 'PUT', body: payload });
  },
  updatePrivacy(payload) {
    return apiRequest('/api/profile/privacy', { method: 'PUT', body: payload });
  },
  changePassword(payload) {
    return apiRequest('/api/profile/password', { method: 'POST', body: payload });
  },
  revokeOtherSessions() {
    return apiRequest('/api/profile/sessions/revoke-others', { method: 'POST' });
  },
  exportData() {
    return apiRequest('/api/profile/export', { method: 'GET' });
  },
  deleteAccount(payload) {
    return apiRequest('/api/profile/delete-account', { method: 'POST', body: payload });
  }
};
