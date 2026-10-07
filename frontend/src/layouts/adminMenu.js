import {
  LayoutDashboard, ShoppingBag, Paintbrush, Users, UserCheck,
  PackageSearch, FolderTree, Tags, Settings, CalendarHeart, ReceiptText,
} from 'lucide-react';
import { ROLES, ADMIN_AREA_ROLES } from '../utils/constants';

// Admin menu. `roles` lists who may see the entry (must match the route guard in AppRoutes); `sub` renders it indented under the previous entry.
export const ADMIN_MENU = [
  { name: 'Tổng quan', path: '/admin', icon: LayoutDashboard, end: true, roles: ADMIN_AREA_ROLES },
  { name: 'Đơn hàng', path: '/admin/invoices', icon: ShoppingBag, roles: ADMIN_AREA_ROLES },
  { name: 'Yêu cầu Custom', path: '/admin/custom', icon: Paintbrush, end: true, roles: ADMIN_AREA_ROLES },
  { name: 'Bảng phí custom', path: '/admin/custom/fee-rules', icon: ReceiptText, sub: true, roles: [ROLES.ADMIN, ROLES.MANAGER] },
  { name: 'Khách hàng', path: '/admin/customers', icon: Users, roles: ADMIN_AREA_ROLES },
  { name: 'Nhân viên', path: '/admin/staff', icon: UserCheck, roles: [ROLES.ADMIN] },
  { name: 'Sản phẩm', path: '/admin/products', icon: PackageSearch, roles: ADMIN_AREA_ROLES },
  { name: 'Danh mục', path: '/admin/categories', icon: FolderTree, roles: ADMIN_AREA_ROLES },
  { name: 'Voucher & Ưu đãi', path: '/admin/vouchers', icon: Tags, roles: ADMIN_AREA_ROLES },
  { name: 'Love Milestone', path: '/admin/milestones', icon: CalendarHeart, roles: ADMIN_AREA_ROLES },
  { name: 'Cài đặt', path: '/admin/settings', icon: Settings, roles: ADMIN_AREA_ROLES },
];

// Pages reachable from the header rather than the menu.
const EXTRA_TITLES = { '/admin/notifications': 'Thông báo' };

/** Title of the current admin page, taken from the longest matching menu path. */
export const adminPageTitle = (pathname) => {
  if (EXTRA_TITLES[pathname]) return EXTRA_TITLES[pathname];
  const match = ADMIN_MENU
    .filter((item) => (item.end ? pathname === item.path : pathname.startsWith(item.path)))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return match ? match.name : 'Quản trị';
};
