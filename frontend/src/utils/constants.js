// Account roles stored in accounts.role on the backend. Exactly three roles.
export const ROLES = {
  CUSTOMER: 'customer',
  STAFF: 'staff',
  ADMIN: 'admin',
};

export const ROLE_LABELS = {
  [ROLES.CUSTOMER]: 'Khách hàng',
  [ROLES.STAFF]: 'Nhân viên cửa hàng',
  [ROLES.ADMIN]: 'Quản trị viên',
};

/** Where an account lands after signing in, and where it is sent back when it opens a page of another role. */
export const getHomePathByRole = (role) => {
  if (role === ROLES.ADMIN) return '/admin';
  if (role === ROLES.STAFF) return '/staff/pos';
  return '/';
};
