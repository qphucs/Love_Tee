import { createContext, useContext } from 'react';

/** Shared by the staff layout and the POS page. */
// setPosCartCount: the POS page reports how many items are in the cart (the logout box warns about them).
export const StaffPosContext = createContext({ setPosCartCount: () => {} });

export const useStaffPos = () => useContext(StaffPosContext);
