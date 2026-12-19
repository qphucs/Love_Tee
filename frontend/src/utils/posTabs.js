/**
 * Sale tabs of the counter ("Hóa đơn chờ") are kept in localStorage per seller (key lovetee_pos_tabs_<email>), see
 * StaffPos. Pages outside the POS screen (Ca bán hàng, Chốt ca) read them here to warn about unpaid tabs.
 */
export const POS_TABS_KEY = 'lovetee_pos_tabs';

/** Shirts in a cart: a pair line holds 2 shirts per pair. */
export const unitsOf = (cart) => (cart || []).reduce((sum, item) => sum + item.quantity * (item.pairKey ? 2 : 1), 0);

/** Saved tabs with items not paid yet: [{ id, no, units, customerName }]. */
export const unpaidTabsOf = (email) => {
  try {
    const saved = JSON.parse(localStorage.getItem(`${POS_TABS_KEY}_${email || 'pos'}`));
    return (Array.isArray(saved?.tabs) ? saved.tabs : [])
      .filter((tab) => Array.isArray(tab.cart) && tab.cart.length > 0)
      .map((tab) => ({ id: tab.id, no: tab.no, units: unitsOf(tab.cart), customerName: tab.customer?.fullName || null }));
  } catch {
    return [];
  }
};
