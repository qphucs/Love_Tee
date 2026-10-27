import { useCallback, useEffect, useMemo, useState } from 'react';
import { CartContext } from './cartContext';
import cartApi from '../../services/cartApi';
import useAuth from '../../hooks/useAuth';

/** Keeps the header cart badge in sync and manages quick cart drawer visibility. Only customers have a cart. */
export function CartProvider({ children }) {
  const { canShop } = useAuth();
  const [itemCount, setItemCount] = useState(0);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const openDrawer = useCallback(() => {
    if (canShop) {
      setIsDrawerOpen(true);
    }
  }, [canShop]);

  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);
  const toggleDrawer = useCallback(() => {
    if (canShop) {
      setIsDrawerOpen((prev) => !prev);
    }
  }, [canShop]);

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
      isDrawerOpen,
      openDrawer,
      closeDrawer,
      toggleDrawer,
    }),
    [itemCount, refreshCart, isDrawerOpen, openDrawer, closeDrawer, toggleDrawer]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export default CartProvider;
