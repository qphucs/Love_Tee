// Account roles stored in accounts.role on the backend.
export const ROLES = {
  CUSTOMER: 'customer',
  ADMIN: 'admin',
  MANAGER: 'manager',
  POS_STAFF: 'pos_staff',
};

// Roles allowed to open the admin area. Staff management is ADMIN only.
export const ADMIN_AREA_ROLES = [ROLES.ADMIN, ROLES.MANAGER, ROLES.POS_STAFF];

export const ROLE_LABELS = {
  [ROLES.CUSTOMER]: 'Khách hàng',
  [ROLES.ADMIN]: 'Quản trị viên',
  [ROLES.MANAGER]: 'Quản lý',
  [ROLES.POS_STAFF]: 'Nhân viên bán hàng',
};

export const isAdminAreaRole = (role) => ADMIN_AREA_ROLES.includes(role);
