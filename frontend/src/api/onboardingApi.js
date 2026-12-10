import { apiRequest } from './client.js';

export const onboardingApi = {
  complete({ goal, routine }) {
    return apiRequest('/api/onboarding/complete', {
      method: 'POST',
      body: { goal, routine }
    });
  }
};
