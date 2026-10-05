import apiClient from './apiClient';

// Cart and checkout preview for the signed-in customer. Errors are thrown (ApiError) so pages can show them.
export const cartApi = {
  getCart: async () => (await apiClient.get('/cart')).data,

  addToCart: async ({ variantId, bundleId, quantity = 1 }) => {
    const payload = { quantity };
    if (variantId) payload.variantId = variantId;
    if (bundleId) payload.bundleId = bundleId;
    return (await apiClient.post('/cart/items', payload)).data;
  },

  updateCartItem: async (cartItemId, quantity) =>
    (await apiClient.put(`/cart/items/${cartItemId}`, { quantity })).data,

  removeCartItem: (cartItemId) => apiClient.delete(`/cart/items/${cartItemId}`),

  clearCart: () => apiClient.delete('/cart'),

  previewCheckout: async ({ addressId, voucherCodes = [], shippingFee } = {}) =>
    (await apiClient.post('/checkout/preview', { addressId, voucherCodes, shippingFee })).data,
};

export default cartApi;
