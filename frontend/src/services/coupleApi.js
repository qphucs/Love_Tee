import apiClient from './apiClient';

export const coupleApi = {
  /** Couples of the signed-in customer: [{ coupleId, coupleName, anniversaryDate, loveDays, status, ... }] */
  getMyCouples: async () => (await apiClient.get('/me/couples')).data || [],
};

export default coupleApi;
