import {
  TrendingUp, ShoppingBag, ReceiptText, FileText, Paintbrush, Users, UserCheck, Boxes,
  Package, PackageSearch, FolderTree, Palette, Tags, Settings, CalendarHeart, BookOpen,
  ShieldCheck, Bell, Sparkles, Images, History,
} from 'lucide-react';

/**
 * Admin menu structured into operational sections:
 * - Doanh thu
 * - Quản lý hóa đơn
<<<<<<< HEAD
 * - Quản lý sản phẩm (Sản phẩm, Danh mục, Size & màu sắc, Quản lý xuất nhập tồn)
=======
 * - Quản lý sản phẩm (Sản phẩm, Danh mục, Size & màu sắc, Xuất nhập tồn)
>>>>>>> origin/feature/cart-checkout-invoice
 * - Quản lý nhân viên
 * - Quản lý khách hàng
 * - Quản lý voucher (Voucher, Love Milestone)
 * - Yêu cầu custom (Yêu cầu custom, Mẫu khách đã làm)
 * - Cài đặt (Phân quyền và vai trò, Cài đặt hệ thống, Thông báo, Tài liệu API, UI Kit & Design)
 */
export const ADMIN_MENU_GROUPS = [
  {
    id: 'main-menu',
    items: [
      { name: 'Doanh thu', path: '/admin', icon: TrendingUp, end: true },
      { name: 'Quản lý hóa đơn', path: '/admin/invoices', icon: ReceiptText },
      { name: 'Lịch sử ca thu ngân', path: '/admin/shifts', icon: History },
      {
        name: 'Quản lý sản phẩm',
        id: 'catalog',
        icon: Package,
        children: [
          { name: 'Sản phẩm', path: '/admin/products', icon: PackageSearch },
          { name: 'Danh mục', path: '/admin/categories', icon: FolderTree },
          { name: 'Size & màu sắc', path: '/admin/product-attributes', icon: Palette },
<<<<<<< HEAD
          { name: 'Quản lý xuất nhập tồn', path: '/admin/inventory', icon: Boxes },
=======
          { name: 'Xuất nhập tồn', path: '/admin/inventory', icon: Boxes },
>>>>>>> origin/feature/cart-checkout-invoice
        ],
      },
      { name: 'Quản lý nhân viên', path: '/admin/staff', icon: UserCheck },
      { name: 'Quản lý khách hàng', path: '/admin/customers', icon: Users },
      {
        name: 'Quản lý voucher',
        id: 'voucher-menu',
        icon: Tags,
        children: [
          { name: 'Voucher', path: '/admin/vouchers', icon: Tags },
          { name: 'Love Milestone', path: '/admin/milestones', icon: CalendarHeart },
        ],
      },
      {
        name: 'Yêu cầu custom',
        id: 'custom-menu',
        icon: Paintbrush,
        children: [
          { name: 'Yêu cầu custom', path: '/admin/custom', icon: Paintbrush, end: true },
          { name: 'Mẫu khách đã làm', path: '/admin/custom/samples', icon: Images },
        ],
      },
      {
        name: 'Cài đặt',
        id: 'settings-menu',
        icon: Settings,
        children: [
          { name: 'Phân quyền và vai trò', path: '/admin/permissions', icon: ShieldCheck },
          { name: 'Cài đặt hệ thống', path: '/admin/settings', icon: Settings },
          { name: 'Thông báo', path: '/admin/notifications', icon: Bell },
          { name: 'Tài liệu API', path: '/admin/api-docs', icon: BookOpen },
          { name: 'UI Kit & Design', path: '/admin/ui-kit', icon: Sparkles },
        ],
      },
    ],
  },
];

// Flat list of the pages (drop-down children included), used for the page title
export const ADMIN_MENU = ADMIN_MENU_GROUPS.flatMap((g) => g.items.flatMap((item) => item.children || [item]));

// Pages reachable from the header rather than the main navigation
const EXTRA_TITLES = {
  '/admin': 'Doanh thu',
  '/admin/invoices': 'Quản lý hóa đơn',
  '/admin/invoices/details': 'Hóa đơn chi tiết',
  '/admin/notifications': 'Thông báo hệ thống',
  '/admin/ui-kit': 'UI Kit & Design System',
  '/admin/permissions': 'Phân quyền & Vai trò người dùng',
  '/admin/wallet': 'Ví & giao dịch',
};

/** Title of the current admin page, taken from the longest matching menu path. */
export const adminPageTitle = (pathname) => {
  if (EXTRA_TITLES[pathname]) return EXTRA_TITLES[pathname];
  const match = ADMIN_MENU
    .filter((item) => !item.external && (item.end ? pathname === item.path : pathname.startsWith(item.path)))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return match ? match.name : 'Quản trị';
};
