import { apiRequest } from './client.js';

export const progressApi = {
  getProgress({ range = 7, goalId = 'all', routineId = 'all' } = {}) {
    const params = new URLSearchParams({
      range: String(range),
      goalId: String(goalId),
      routineId: String(routineId)
    });
    return apiRequest(`/api/progress?${params.toString()}`, { method: 'GET' });
  },
  saveReflection(payload) {
    return apiRequest('/api/progress/reflection', {
      method: 'POST',
      body: payload
    });
  }
};
