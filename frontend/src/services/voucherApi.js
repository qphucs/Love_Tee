import apiClient from './apiClient';

export const voucherApi = {
  /** Wallet: own vouchers and those of the couple. status: available | used | expired (empty = all). */
  getMine: async (status) => (await apiClient.get('/me/vouchers', { params: { status } })).data || [],
  /**
   * Vouchers to pick for an order (issued ones and public codes not used yet), with eligible / reason /
   * discountAmount, best first. The couple is read by the backend.
   */
  getAvailable: async (subtotalAmount, shippingFee) =>
    (await apiClient.get('/vouchers/available', { params: { subtotalAmount, shippingFee } })).data || [],
  /** { valid, message, code, discountType, summary, discountAmount, customerVoucherId } */
  validate: async (code, subtotalAmount, shippingFee) =>
    (await apiClient.post('/vouchers/validate', { code, subtotalAmount, shippingFee })).data,
};

export default voucherApi;
