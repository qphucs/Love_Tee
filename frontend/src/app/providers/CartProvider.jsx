import { useCallback, useEffect, useMemo, useState } from 'react';
import { CartContext } from './cartContext';
import cartApi from '../../services/cartApi';
import useAuth from '../../hooks/useAuth';

/** Keeps the header cart badge in sync. Only customers have a cart. */
export function CartProvider({ children }) {
  const { isCustomer } = useAuth();
  const [itemCount, setItemCount] = useState(0);

  const refreshCart = useCallback(async () => {
    if (!isCustomer) {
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
  }, [isCustomer]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const value = useMemo(() => ({ itemCount, refreshCart }), [itemCount, refreshCart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export default CartProvider;
