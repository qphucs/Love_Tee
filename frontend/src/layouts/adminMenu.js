import {
  TrendingUp, ReceiptText, Wallet, Paintbrush, Users, UserCheck, Boxes,
  Package, PackageSearch, FolderTree, Palette, Tags, Settings, CalendarHeart,
  Bell, Images, History, MessageSquareText, Percent, Gift, Heart, CalendarDays, ClipboardList,
} from 'lucide-react';

/**
 * Admin menu structured into operational sections:
 * - Doanh thu
 * - Quản lý hóa đơn
 * - Quản lý sản phẩm (Sản phẩm, Quản lý xuất nhập tồn, Đánh giá sản phẩm). Danh mục và Size & màu sắc mở từ trang Sản phẩm.
 * - Quản lý người dùng (Nhân viên, Khách hàng)
 * - Khuyến mãi & voucher (Voucher, Quà tặng, Chương trình giảm giá)
 * - Cặp đôi (Cặp đôi đang yêu, Love Milestone)
 * - Yêu cầu custom (Yêu cầu custom, Mẫu khách đã làm)
 * - Cài đặt (Cài đặt hệ thống, Thông báo)
 */
export const ADMIN_MENU_GROUPS = [
  {
    id: 'main-menu',
    items: [
      { name: 'Doanh thu', path: '/admin', icon: TrendingUp, end: true },
      { name: 'Quản lý hóa đơn', path: '/admin/invoices', icon: ReceiptText },
      { name: 'Ví & giao dịch', path: '/admin/wallet', icon: Wallet },
      {
        name: 'Quản lý sản phẩm',
        id: 'catalog',
        icon: Package,
        children: [
          { name: 'Sản phẩm', path: '/admin/products', icon: PackageSearch },
          { name: 'Quản lý xuất nhập tồn', path: '/admin/inventory', icon: Boxes },
          { name: 'Đánh giá sản phẩm', path: '/admin/reviews', icon: MessageSquareText },
        ],
      },
      {
        name: 'Quản lý người dùng',
        id: 'users-menu',
        icon: Users,
        children: [
          { name: 'Nhân viên', path: '/admin/staff', icon: UserCheck },
          { name: 'Khách hàng', path: '/admin/customers', icon: Users },
          { name: 'Lịch sử ca', path: '/admin/shifts', icon: History },
          { name: 'Lịch làm', path: '/admin/schedules', icon: CalendarDays },
          { name: 'Bảng công', path: '/admin/timesheets', icon: ClipboardList },
        ],
      },
      {
        name: 'Khuyến mãi & voucher',
        id: 'voucher-menu',
        icon: Tags,
        children: [
          { name: 'Voucher', path: '/admin/vouchers', icon: Tags },
          { name: 'Quà tặng', path: '/admin/gifts', icon: Gift },
          { name: 'Chương trình giảm giá', path: '/admin/promotions', icon: Percent },
        ],
      },
      {
        name: 'Cặp đôi',
        id: 'couples-menu',
        icon: Heart,
        children: [
          { name: 'Cặp đôi đang yêu', path: '/admin/couples', icon: Heart },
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
          { name: 'Cài đặt hệ thống', path: '/admin/settings', icon: Settings },
          { name: 'Thông báo', path: '/admin/notifications', icon: Bell },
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
  '/admin/wallet': 'Ví & giao dịch',
  '/admin/categories': 'Danh mục',
  '/admin/product-attributes': 'Size & màu sắc',
};

/** Title of the current admin page, taken from the longest matching menu path. */
export const adminPageTitle = (pathname) => {
  if (EXTRA_TITLES[pathname]) return EXTRA_TITLES[pathname];
  const match = ADMIN_MENU
    .filter((item) => !item.external && (item.end ? pathname === item.path : pathname.startsWith(item.path)))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return match ? match.name : 'Quản trị';
};
