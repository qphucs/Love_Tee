import { apiV2 } from './apiClient';

// Cart and checkout preview of the signed-in customer (API v2). Errors are thrown (ApiError) so pages can show them.
export const cartApi = {
  getCart: () => apiV2.get('/cart'),

  /** 201 with the cart line (a variant already in the cart gets a higher quantity). */
  addToCart: ({ variantId, quantity = 1 }) => apiV2.post('/cart/items', { variantId, quantity }),

  /** 201 with the two lines of the pair (the same two shirts already in the cart get a higher quantity). */
  addPair: ({ firstVariantId, secondVariantId, quantity = 1 }) => apiV2.post('/cart/pairs', { firstVariantId, secondVariantId, quantity }),

  /** variantId (optional): another colour / size of the same product; a variant already in the cart absorbs the line. A line of a pair: the quantity of the whole pair. */
  updateCartItem: (cartItemId, quantity, variantId) =>
    apiV2.patch(`/cart/items/${cartItemId}`, variantId ? { quantity, variantId } : { quantity }),

  /** A line of a pair removes the whole pair. */
  removeCartItem: (cartItemId) => apiV2.delete(`/cart/items/${cartItemId}`),

  clearCart: () => apiV2.delete('/cart/items'),

  /** The shipping fee is computed by the backend. cartItemIds: the ticked lines (missing = the whole cart). */
  previewCheckout: ({ addressId, voucherCodes = [], cartItemIds } = {}) =>
    apiV2.post('/checkout/preview', { addressId, voucherCodes, cartItemIds }),
};

export default cartApi;
