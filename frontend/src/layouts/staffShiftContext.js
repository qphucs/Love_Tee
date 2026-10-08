import { createContext, useContext } from 'react';

/** The open POS shift of the signed-in seller, shared by the staff layout header and the POS page. */
export const StaffShiftContext = createContext({ shift: null, shiftError: null, setShift: () => {}, refreshShift: async () => {} });

export const useStaffShift = () => useContext(StaffShiftContext);
