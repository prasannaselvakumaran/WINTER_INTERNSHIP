import { apiRequest } from './client.js';

export const goalsRoutinesApi = {
  getWorkspace(status = 'All') {
    const query =
      status && status !== 'All'
        ? `?include=details&status=${encodeURIComponent(status)}`
        : '?include=details';
    return apiRequest(`/api/goals${query}`, { method: 'GET' });
  },
  createGoal(payload) {
    return apiRequest('/api/goals', {
      method: 'POST',
      body: payload
    });
  },
  updateGoal(goalId, payload) {
    return apiRequest(`/api/goals/${goalId}`, {
      method: 'PATCH',
      body: payload
    });
  },
  createRoutine(payload) {
    return apiRequest('/api/routines', {
      method: 'POST',
      body: payload
    });
  },
  updateRoutine(routineId, payload) {
    return apiRequest(`/api/routines/${routineId}`, {
      method: 'PATCH',
      body: payload
    });
  }
};
