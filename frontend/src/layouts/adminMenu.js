import {
  LayoutDashboard, ShoppingBag, Paintbrush, Users, UserCheck, Boxes, Store,
  Package, PackageSearch, FolderTree, Tags, Settings, CalendarHeart, ReceiptText, BookOpen, Wallet,
  ShieldCheck, Bell, Sparkles,
} from 'lucide-react';

/**
 * Admin menu grouped into 5 distinct operational domains:
 * 1. Nhân viên (Staff & Counter POS)
 * 2. Quản lý (Orders, "Quản lý sản phẩm" = products / categories / stock, Custom Studio)
 * 3. Khách hàng (Customers, Wallet, Vouchers & Milestones)
 * 4. Phân quyền (RBAC Roles & Access Control)
 * 5. Hệ thống (System Settings, Notifications, API Docs & UI Kit)
 */
export const ADMIN_MENU_GROUPS = [
  {
    group: 'Nhân viên',
    id: 'staff-group',
    items: [
      { name: 'Nhân viên', path: '/admin/staff', icon: UserCheck },
      { name: 'Bán tại quầy', path: '/staff/pos', icon: Store, external: true },
    ],
  },
  {
    group: 'Quản lý',
    id: 'management-group',
    items: [
      { name: 'Tổng quan', path: '/admin', icon: LayoutDashboard, end: true },
      { name: 'Đơn hàng', path: '/admin/invoices', icon: ShoppingBag },
      {
        name: 'Quản lý sản phẩm',
        id: 'catalog',
        icon: Package,
        // a parent opening a drop-down: no page of its own
        children: [
          { name: 'Sản phẩm', path: '/admin/products', icon: PackageSearch },
          { name: 'Danh mục', path: '/admin/categories', icon: FolderTree },
          { name: 'Kho hàng', path: '/admin/inventory', icon: Boxes },
        ],
      },
      { name: 'Yêu cầu Custom', path: '/admin/custom', icon: Paintbrush, end: true },
      { name: 'Bảng phí custom', path: '/admin/custom/fee-rules', icon: ReceiptText, sub: true },
    ],
  },
  {
    group: 'Khách hàng',
    id: 'customer-group',
    items: [
      { name: 'Khách hàng', path: '/admin/customers', icon: Users },
      { name: 'Ví & giao dịch', path: '/admin/wallet', icon: Wallet },
      { name: 'Voucher & Ưu đãi', path: '/admin/vouchers', icon: Tags },
      { name: 'Love Milestone', path: '/admin/milestones', icon: CalendarHeart },
    ],
  },
  {
    group: 'Phân quyền',
    id: 'permission-group',
    items: [
      { name: 'Phân quyền & Vai trò', path: '/admin/permissions', icon: ShieldCheck },
    ],
  },
  {
    group: 'Hệ thống',
    id: 'system-group',
    items: [
      { name: 'Cài đặt', path: '/admin/settings', icon: Settings },
      { name: 'Thông báo', path: '/admin/notifications', icon: Bell },
      { name: 'Tài liệu API', path: '/admin/api-docs', icon: BookOpen },
      { name: 'UI Kit & Design', path: '/admin/ui-kit', icon: Sparkles },
    ],
  },
];

// Flat list of the pages (drop-down children included), used for the page title
export const ADMIN_MENU = ADMIN_MENU_GROUPS.flatMap((g) => g.items.flatMap((item) => item.children || [item]));

// Pages reachable from the header rather than the main navigation
const EXTRA_TITLES = {
  '/admin/notifications': 'Thông báo hệ thống',
  '/admin/ui-kit': 'UI Kit & Design System',
  '/admin/permissions': 'Phân quyền & Vai trò người dùng',
};

/** Title of the current admin page, taken from the longest matching menu path. */
export const adminPageTitle = (pathname) => {
  if (EXTRA_TITLES[pathname]) return EXTRA_TITLES[pathname];
  const match = ADMIN_MENU
    .filter((item) => !item.external && (item.end ? pathname === item.path : pathname.startsWith(item.path)))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return match ? match.name : 'Quản trị';
};
