import apiClient from './apiClient';

const data = async (request) => (await request).data;

export const coupleApi = {
  /** The couple of the signed-in customer (pending or active) or null. Reached milestones are granted first. */
  getMyCouple: async () => (await apiClient.get('/me/couples')).data ?? null,
  /** Creates a pending couple and invites the partner. Returns { message, data }. */
  create: (coupleName, partnerPhone) => apiClient.post('/couples', { coupleName, partnerPhone }),
  rename: (coupleId, coupleName) => data(apiClient.put(`/couples/${coupleId}`, { coupleName })),
  leave: (coupleId) => apiClient.put(`/couples/${coupleId}/leave`),

  /** Invite another phone while the couple is pending. Returns { message, data }. */
  sendInvitation: (coupleId, partnerPhone) => apiClient.post(`/couples/${coupleId}/invitations`, { partnerPhone }),
  cancelInvitation: (coupleId) => apiClient.delete(`/couples/${coupleId}/invitations`),
  /** Invitations waiting for me: [{ coupleId, coupleName, inviterName, invitedAt, expiresAt }] */
  getMyInvitations: async () => (await apiClient.get('/me/couple-invitations')).data || [],
  accept: (coupleId) => data(apiClient.post(`/couple-invitations/${coupleId}/accept`)),
  decline: (coupleId) => apiClient.post(`/couple-invitations/${coupleId}/decline`),

  /** Public list of active milestones with their reward text. */
  getMilestones: async () => (await apiClient.get('/milestones')).data || [],
  checkMilestones: (coupleId) => data(apiClient.post(`/couples/${coupleId}/check-milestones`)),
  /** { reward, voucher, rewardPoints, sharedPoints, message } */
  claimReward: (rewardId) => data(apiClient.post(`/couple-milestone-rewards/${rewardId}/claim`)),
};

export default coupleApi;
