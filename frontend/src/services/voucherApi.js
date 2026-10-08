import apiClient from './apiClient';

export const voucherApi = {
  /** Wallet: own vouchers and those of the couple. status: available | used | expired (empty = all). */
  getMine: async (status) => (await apiClient.get('/me/vouchers', { params: { status } })).data || [],
  /**
   * Voucher picker of the cart checkout: own, couple and public vouchers with the discount for the current cart or
   * the reason they cannot be used (eligible / reason / discountAmount / recommended), best first.
   */
  getCheckoutOptions: async () => (await apiClient.get('/checkout/vouchers')).data || [],
  /** Same list for the order of a custom request. */
  getCustomRequestOptions: async (customRequestId) =>
    (await apiClient.get(`/custom-requests/${customRequestId}/vouchers`)).data || [],
  /** { valid, message, code, discountType, summary, discountAmount, customerVoucherId } */
  validate: async (code, subtotalAmount, shippingFee) =>
    (await apiClient.post('/vouchers/validate', { code, subtotalAmount, shippingFee })).data,
};

export default voucherApi;
