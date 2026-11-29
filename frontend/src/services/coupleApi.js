import { apiClient, apiV2 } from './apiClient';

// Love Day through API v2. Actions are POST /couples/{id}/actions/{name}; the pages show their own success texts.
export const coupleApi = {
  /** The active couple of the signed-in customer (milestones granted first) or the invitation they sent, or null (204). */
  getMyCouple: async () => (await apiV2.get('/me/couple')) ?? null,
  /** Sends an invitation by ID LoveTee (201, pending couple). */
  create: (coupleName, loveId, anniversaryDate) => apiV2.post('/couples', { coupleName, loveId, anniversaryDate }),
  /** Masked preview of an ID LoveTee → { loveId, maskedName, avatarUrl, lookupsLeftThisHour } (404 / 400 / 429 shown by the form). */
  lookup: async (loveId) => (await apiClient.get(`/couples/lookup?loveId=${encodeURIComponent(loveId)}`, { silent: true })).data,
  /** Hồ sơ couple → { state: single | invited | received | active, myLoveId, loveIdChangesLeftToday, couple, invitations, serverNow } */
  summary: async () => (await apiClient.get('/me/couple/summary')).data,
  rename: (coupleId, coupleName) => apiV2.patch(`/couples/${coupleId}`, { coupleName }),
  updateProfile: (coupleId, anniversaryDate) => apiV2.put(`/couples/${coupleId}/profile`, { anniversaryDate }),
  uploadPhoto: (coupleId, file) => {
    const body = new FormData();
    body.append('file', file);
    return apiV2.post(`/couples/${coupleId}/photo`, body);
  },
  deletePhoto: (coupleId) => apiV2.delete(`/couples/${coupleId}/photo`),
  leave: (coupleId) => apiV2.post(`/couples/${coupleId}/actions/leave`),

  /** The owner withdraws the pending invitation. */
  cancelInvitation: (coupleId) => apiV2.post(`/couples/${coupleId}/actions/cancel`),
  /** [{ coupleId, coupleName, inviterName, invitedAt, expiresAt }] */
  getMyInvitations: async () => (await apiV2.get('/me/couple-invitations')) || [],
  accept: (coupleId) => apiV2.post(`/couples/${coupleId}/actions/accept`),
  decline: (coupleId) => apiV2.post(`/couples/${coupleId}/actions/decline`),

  /** Public list of active milestones with their reward text. */
  getMilestones: async () => (await apiV2.get('/milestones')) || [],
  /** { coupleId, loveDays, newRewards, serverNow } */
  checkMilestones: (coupleId) => apiV2.post(`/couples/${coupleId}/actions/check-milestones`),
  /** { reward, voucher, rewardPoints, sharedPoints, message } */
  claimReward: (rewardId) => apiV2.post(`/couple-rewards/${rewardId}/actions/claim`),
  /** Daily heart check-in for the TikTok-style relationship streak. */
  heartCheckIn: (coupleId, note = '') => apiV2.post(`/couples/${coupleId}/actions/heart-checkin`, { note }),
  /** Spend 1 of 5 love revives to restore a broken streak. */
  reviveStreak: (coupleId) => apiV2.post(`/couples/${coupleId}/actions/revive-streak`),
  /** Fetches the Love Quote of the Day (with optional refresh param). */
  getDailyLoveQuote: (refresh = false) => apiV2.get('/love-quotes/daily', { params: refresh ? { refresh: 'true' } : {} }),
};

export default coupleApi;
