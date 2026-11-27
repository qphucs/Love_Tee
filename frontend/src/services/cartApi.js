import { apiV2 } from './apiClient';

// Cart and checkout preview of the signed-in customer (API v2). Errors are thrown (ApiError) so pages can show them.
export const cartApi = {
  getCart: () => apiV2.get('/cart'),

  /** 201 with the cart line (a variant already in the cart gets a higher quantity). */
  addToCart: ({ variantId, quantity = 1 }) => apiV2.post('/cart/items', { variantId, quantity }),

  /**
   * "Áo cặp": two shirts of one product (each its own size and colour; the same variant twice is allowed) at the pair
   * price. quantity = number of pairs. 201 with the two cart lines (they share pairGroupId).
   */
  addPair: ({ firstVariantId, secondVariantId, quantity = 1 }) =>
    apiV2.post('/cart/pairs', { firstVariantId, secondVariantId, quantity }),

  /** variantId (optional): another colour / size of the same product; a variant already in the cart absorbs the line. */
  updateCartItem: (cartItemId, quantity, variantId) =>
    apiV2.patch(`/cart/items/${cartItemId}`, variantId ? { quantity, variantId } : { quantity }),

  removeCartItem: (cartItemId) => apiV2.delete(`/cart/items/${cartItemId}`),

  clearCart: () => apiV2.delete('/cart/items'),

  /** The shipping fee is computed by the backend. cartItemIds: the ticked lines (missing = the whole cart). */
  previewCheckout: ({ addressId, voucherCodes = [], cartItemIds } = {}) =>
    apiV2.post('/checkout/preview', { addressId, voucherCodes, cartItemIds }),
};

export default cartApi;
