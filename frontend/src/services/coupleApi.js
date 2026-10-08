import apiClient from './apiClient';

const data = async (request) => (await request).data;

export const coupleApi = {
  /** The active couple of the signed-in customer (milestones granted first) or the invitation they sent, or null. */
  getMyCouple: async () => (await apiClient.get('/me/couple')).data ?? null,
  /** Sends an invitation (pending couple). Always answers "Đã gửi lời mời nếu số điện thoại hợp lệ". Returns { message, data }. */
  create: (coupleName, partnerPhone) => apiClient.post('/couples', { coupleName, partnerPhone }),
  rename: (coupleId, coupleName) => data(apiClient.put(`/couples/${coupleId}/name`, { coupleName })),
  leave: (coupleId) => apiClient.post(`/couples/${coupleId}/leave`),

  /** The owner withdraws the pending invitation. */
  cancelInvitation: (coupleId) => apiClient.post(`/couples/${coupleId}/cancel`),
  /** { invitations: [{ coupleId, coupleName, inviterName, invitedAt, expiresAt }], serverNow } */
  getMyInvitations: async () => (await apiClient.get('/me/couple-invitations')).data?.invitations || [],
  accept: (coupleId) => data(apiClient.post(`/couples/${coupleId}/accept`)),
  decline: (coupleId) => apiClient.post(`/couples/${coupleId}/decline`),

  /** Public list of active milestones with their reward text. */
  getMilestones: async () => (await apiClient.get('/milestones')).data || [],
  /** { coupleId, loveDays, newRewards, serverNow } */
  checkMilestones: (coupleId) => data(apiClient.post(`/couples/${coupleId}/check-milestones`)),
  /** { reward, voucher, rewardPoints, sharedPoints, message } */
  claimReward: (rewardId) => data(apiClient.post(`/couple-milestone-rewards/${rewardId}/claim`)),
};

export default coupleApi;
