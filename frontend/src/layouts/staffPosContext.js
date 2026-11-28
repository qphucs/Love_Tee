import { createContext, useContext } from 'react';

/**
 * Shared by the staff layout and the POS page.
 * setPosCartCount: the POS page reports how many items are in the cart (the logout box warns about them).
 * shift: the open cash-desk shift of the seller (undefined = loading, null = none); refreshShift reads it again.
 */
export const StaffPosContext = createContext({
  setPosCartCount: () => {}, shift: null, shiftError: null, setShift: () => {}, refreshShift: async () => {},
});

export const useStaffPos = () => useContext(StaffPosContext);
