import { createContext, useContext } from 'react';

/** The open POS shift of the signed-in seller, shared by the staff layout header and the POS page. */
// setPosCartCount: the POS page reports how many items are in the cart (the logout box warns about them).
export const StaffShiftContext = createContext({
  shift: null, shiftError: null, setShift: () => {}, refreshShift: async () => {}, setPosCartCount: () => {},
});

export const useStaffShift = () => useContext(StaffShiftContext);
