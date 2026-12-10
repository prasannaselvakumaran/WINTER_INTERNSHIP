import { apiRequest } from './client.js';

export const authApi = {
  register({ fullName, email, password, confirmPassword }) {
    return apiRequest('/api/auth/register', {
      method: 'POST',
      body: { fullName, email, password, confirmPassword }
    });
  },
  login({ email, password }) {
    return apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email, password }
    });
  },
  getCurrentUser() {
    return apiRequest('/api/auth/me', {
      method: 'GET'
    });
  },
  logout() {
    return apiRequest('/api/auth/logout', {
      method: 'POST'
    });
  },
  requestPasswordReset({ email }) {
    return apiRequest('/api/auth/forgot-password', {
      method: 'POST',
      body: { email }
    });
  }
};
