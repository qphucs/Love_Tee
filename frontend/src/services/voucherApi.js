import { apiV2 } from './apiClient';

export const voucherApi = {
  /**
   * Wallet (API v2): own vouchers and those of the couple. status: available | used | expired (empty = all).
   * Returns { items, page, size, totalItems, totalPages }.
   */
  /** group: discount | shipping | gift (empty = all) */
  getMine: (status, page = 0, size = 10, group) => apiV2.get('/me/vouchers', { params: { status, page, size, group: group || undefined } }),
  /**
   * Voucher picker of the cart checkout (API v2): own, couple and public vouchers with the discount for the current
   * cart or the reason they cannot be used (eligible / reason / discountAmount / recommended), best first.
   * cartItemIds: the ticked cart lines the discount is computed for (missing = the whole cart).
   */
  getCheckoutOptions: async (cartItemIds) => (await apiV2.get('/checkout/vouchers', { params: { cartItemIds } })) || [],
  /** { valid, message, code, discountType, summary, discountAmount, customerVoucherId } */
  validate: (code, subtotalAmount, shippingFee) =>
    apiV2.post('/vouchers/actions/validate', { code, subtotalAmount, shippingFee }),
};

export default voucherApi;
