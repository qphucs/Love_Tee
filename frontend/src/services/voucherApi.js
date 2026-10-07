import apiClient from './apiClient';

export const voucherApi = {
  /** Customer vouchers usable for an order of this goods subtotal. */
  getAvailable: async (subtotalAmount, coupleId) =>
    (await apiClient.get('/vouchers/available', { params: { subtotalAmount, coupleId } })).data || [],
};

export default voucherApi;
