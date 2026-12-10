import { apiRequest } from './client.js';

export const circlesApi = {
  getWorkspace() {
    return apiRequest('/api/circles', { method: 'GET' });
  },
  createCircle(payload) {
    return apiRequest('/api/circles', { method: 'POST', body: payload });
  },
  joinByCode(inviteCode) {
    return apiRequest('/api/circles/join', {
      method: 'POST',
      body: { inviteCode }
    });
  },
  respondToInvitation(invitationId, decision) {
    return apiRequest(`/api/circles/invitations/${invitationId}/respond`, {
      method: 'POST',
      body: { decision }
    });
  },
  inviteMember(circleId, email) {
    return apiRequest(`/api/circles/${circleId}/invitations`, {
      method: 'POST',
      body: { email }
    });
  },
  cancelInvitation(circleId, invitationId) {
    return apiRequest(`/api/circles/${circleId}/invitations/${invitationId}`, {
      method: 'DELETE'
    });
  },
  updatePrivacy(circleId, payload) {
    return apiRequest(`/api/circles/${circleId}/privacy`, {
      method: 'PUT',
      body: payload
    });
  },
  shareUpdate(circleId, content) {
    return apiRequest(`/api/circles/${circleId}/updates`, {
      method: 'POST',
      body: { content }
    });
  },
  sendInteraction(circleId, payload) {
    return apiRequest(`/api/circles/${circleId}/interactions`, {
      method: 'POST',
      body: payload
    });
  },
  setPartner(circleId, partnerUserId) {
    return apiRequest(`/api/circles/${circleId}/partner`, {
      method: 'POST',
      body: { partnerUserId }
    });
  },
  removePartner() {
    return apiRequest('/api/circles/partner', { method: 'DELETE' });
  },
  removeMember(circleId, memberId) {
    return apiRequest(`/api/circles/${circleId}/members/${memberId}`, {
      method: 'DELETE'
    });
  },
  leaveCircle(circleId) {
    return apiRequest(`/api/circles/${circleId}/leave`, {
      method: 'POST'
    });
  },
  reportCircle(circleId, payload) {
    return apiRequest(`/api/circles/${circleId}/reports`, {
      method: 'POST',
      body: payload
    });
  }
};
