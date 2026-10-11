import apiClient, { apiV2 } from './apiClient';

export const voucherApi = {
  /**
   * Wallet (API v2): own vouchers and those of the couple. status: available | used | expired (empty = all).
   * Returns { items, page, size, totalItems, totalPages }.
   */
  getMine: (status, page = 0, size = 10) => apiV2.get('/me/vouchers', { params: { status, page, size } }),
  /**
   * Voucher picker of the cart checkout (API v2): own, couple and public vouchers with the discount for the current
   * cart or the reason they cannot be used (eligible / reason / discountAmount / recommended), best first.
   */
  getCheckoutOptions: async () => (await apiV2.get('/checkout/vouchers')) || [],
  /** Same list for the order of a custom request (custom module, still API v1). */
  getCustomRequestOptions: async (customRequestId) =>
    (await apiClient.get(`/custom-requests/${customRequestId}/vouchers`)).data || [],
  /** { valid, message, code, discountType, summary, discountAmount, customerVoucherId } */
  validate: (code, subtotalAmount, shippingFee) =>
    apiV2.post('/vouchers/actions/validate', { code, subtotalAmount, shippingFee }),
};

export default voucherApi;
