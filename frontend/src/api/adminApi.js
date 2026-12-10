import { apiRequest } from './client.js';

function buildQuery(params) {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value) !== '') {
      qs.set(key, String(value));
    }
  }
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : '';
}

export const adminApi = {
  getOverview() {
    return apiRequest('/api/admin/overview');
  },

  getUsers({ search = '', status = 'All', page = 1, limit = 20 } = {}) {
    return apiRequest(`/api/admin/users${buildQuery({ search, status, page, limit })}`);
  },

  getUserDetails(userId) {
    return apiRequest(`/api/admin/users/${userId}`);
  },

  updateUserStatus(userId, { status, reason }) {
    return apiRequest(`/api/admin/users/${userId}/status`, {
      method: 'PATCH',
      body: { status, reason }
    });
  },

  getCircles({ status = 'All', search = '' } = {}) {
    return apiRequest(`/api/admin/circles${buildQuery({ status, search })}`);
  },

  updateCircleStatus(circleId, { status, reason }) {
    return apiRequest(`/api/admin/circles/${circleId}/status`, {
      method: 'PATCH',
      body: { status, reason }
    });
  },

  getReports({ status = 'All' } = {}) {
    return apiRequest(`/api/admin/reports${buildQuery({ status })}`);
  },

  decideReport(reportId, { decision, reason, restrictCircle = false }) {
    return apiRequest(`/api/admin/reports/${reportId}/decision`, {
      method: 'POST',
      body: { decision, reason, restrictCircle }
    });
  },

  getActivity({ targetType = 'All', search = '' } = {}) {
    return apiRequest(`/api/admin/activity${buildQuery({ targetType, search })}`);
  }
};
