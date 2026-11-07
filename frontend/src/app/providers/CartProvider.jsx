import { useCallback, useEffect, useMemo, useState } from 'react';
import { CartContext } from './cartContext';
import cartApi from '../../services/cartApi';
import useAuth from '../../hooks/useAuth';

const UNSELECTED_KEY = 'lovetee_cart_unselected';

/** Cart lines the customer un-ticked (kept per browser tab): new lines are ticked by default. */
const readUnselected = () => {
  try {
    const ids = JSON.parse(sessionStorage.getItem(UNSELECTED_KEY));
    return new Set(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set();
  }
};

/**
 * Keeps the header cart badge in sync and which cart lines are ticked for checkout.
 * Only customers have a cart. Lines that cannot be bought (available === false) are never ticked; the lines that are
 * not ticked stay in the cart when the order is placed.
 */
export function CartProvider({ children }) {
  const { canShop } = useAuth();
  const [itemCount, setItemCount] = useState(0);
  const [unselected, setUnselected] = useState(readUnselected);

  const updateUnselected = useCallback((change) => {
    setUnselected((current) => {
      const next = change(new Set(current));
      try {
        sessionStorage.setItem(UNSELECTED_KEY, JSON.stringify([...next]));
      } catch {
        // storage unavailable: the choice lasts until the page is reloaded
      }
      return next;
    });
  }, []);

  /** Ticks / un-ticks one cart line. */
  const toggleItem = useCallback((cartItemId) => updateUnselected((set) => {
    if (set.has(cartItemId)) set.delete(cartItemId);
    else set.add(cartItemId);
    return set;
  }), [updateUnselected]);

  /** Ticks (selected = true) or un-ticks all the given cart line ids ("chọn tất cả"). */
  const setItemsSelected = useCallback((cartItemIds, selected) => updateUnselected((set) => {
    cartItemIds.forEach((id) => (selected ? set.delete(id) : set.add(id)));
    return set;
  }), [updateUnselected]);

  /** A cart line (item of GET /cart) is ticked for checkout. */
  const isSelected = useCallback((item) => item.available !== false && !unselected.has(item.cartItemId), [unselected]);

  const refreshCart = useCallback(async () => {
    if (!canShop) {
      setItemCount(0);
      return;
    }
    try {
      const cart = await cartApi.getCart();
      const count = (cart?.items || []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
      setItemCount(count);
    } catch {
      // The badge is informational; pages show their own errors.
    }
  }, [canShop]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const value = useMemo(
    () => ({
      itemCount,
      refreshCart,
      isSelected,
      toggleItem,
      setItemsSelected,
    }),
    [itemCount, refreshCart, isSelected, toggleItem, setItemsSelected]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export default CartProvider;
