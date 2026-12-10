import { apiRequest } from './client.js';

export const todayApi = {
  getDashboard() {
    return apiRequest('/api/today', { method: 'GET' });
  },
  submitCheckIn(occurrenceId, payload) {
    return apiRequest(`/api/commitments/${occurrenceId}/checkin`, {
      method: 'POST',
      body: payload
    });
  },
  applyRecovery(decisions) {
    return apiRequest('/api/today/recovery', {
      method: 'POST',
      body: { decisions }
    });
  }
};
