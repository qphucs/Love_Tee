import {
  LayoutDashboard, ShoppingBag, Paintbrush, Users, UserCheck, Boxes, Store,
  PackageSearch, FolderTree, Tags, Settings, CalendarHeart, ReceiptText, BookOpen, Wallet,
} from 'lucide-react';

// Admin menu (the admin area is admin only). `sub` renders an entry indented under the previous one;
// `external` opens another area (the store counter keeps its own layout).
export const ADMIN_MENU = [
  { name: 'Tổng quan', path: '/admin', icon: LayoutDashboard, end: true },
  { name: 'Đơn hàng', path: '/admin/invoices', icon: ShoppingBag },
  { name: 'Yêu cầu Custom', path: '/admin/custom', icon: Paintbrush, end: true },
  { name: 'Bảng phí custom', path: '/admin/custom/fee-rules', icon: ReceiptText, sub: true },
  { name: 'Khách hàng', path: '/admin/customers', icon: Users },
  { name: 'Ví & giao dịch', path: '/admin/wallet', icon: Wallet },
  { name: 'Nhân viên', path: '/admin/staff', icon: UserCheck },
  { name: 'Sản phẩm', path: '/admin/products', icon: PackageSearch },
  { name: 'Danh mục', path: '/admin/categories', icon: FolderTree },
  { name: 'Kho hàng', path: '/admin/inventory', icon: Boxes },
  { name: 'Voucher & Ưu đãi', path: '/admin/vouchers', icon: Tags },
  { name: 'Love Milestone', path: '/admin/milestones', icon: CalendarHeart },
  { name: 'Bán tại quầy', path: '/staff/pos', icon: Store, external: true },
  { name: 'Tài liệu API', path: '/admin/api-docs', icon: BookOpen },
  { name: 'Cài đặt', path: '/admin/settings', icon: Settings },
];

// Pages reachable from the header rather than the menu.
const EXTRA_TITLES = {
  '/admin/notifications': 'Thông báo',
  '/admin/ui-kit': 'UI Kit & Design System',
};

/** Title of the current admin page, taken from the longest matching menu path. */
export const adminPageTitle = (pathname) => {
  if (EXTRA_TITLES[pathname]) return EXTRA_TITLES[pathname];
  const match = ADMIN_MENU
    .filter((item) => !item.external && (item.end ? pathname === item.path : pathname.startsWith(item.path)))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return match ? match.name : 'Quản trị';
};
