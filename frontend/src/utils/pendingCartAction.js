// When a guest clicks "add to cart", the choice is remembered here, the guest is sent to login,
// and the product page completes the action after they come back signed in.
const PENDING_CART_KEY = 'lovetee_pending_cart_action';

export const pendingCartAction = {
  /** secondVariantId: set for a pair ("Áo cặp"), quantity is then the number of pairs. */
  save({ productId, variantId, secondVariantId = null, quantity, buyNow = false }) {
    try {
      sessionStorage.setItem(PENDING_CART_KEY, JSON.stringify({ productId, variantId, secondVariantId, quantity, buyNow }));
    } catch {
      // ignore: the guest just has to click again after signing in
    }
  },

  /** Returns and removes the pending action for this product, or null. */
  takeFor(productId) {
    try {
      const raw = sessionStorage.getItem(PENDING_CART_KEY);
      if (!raw) return null;
      const action = JSON.parse(raw);
      if (String(action.productId) !== String(productId)) return null;
      sessionStorage.removeItem(PENDING_CART_KEY);
      return action;
    } catch {
      return null;
    }
  },
};

export default pendingCartAction;
