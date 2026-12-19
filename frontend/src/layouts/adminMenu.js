import {
  TrendingUp, ReceiptText, Wallet, Paintbrush, Users, UserCheck, Boxes,
  Package, PackageSearch, Tags, Settings, CalendarHeart,
  Bell, Images, History, MessageSquareText, Percent, Gift, Heart, CalendarDays, ClipboardList,
} from 'lucide-react';

/**
 * Admin menu, grouped by what the admin is doing:
 * - Doanh thu (đứng riêng)
 * - Bán hàng (Quản lý hóa đơn, Lịch sử ca, Ví & giao dịch)
 * - Sản phẩm & kho (Sản phẩm, Quản lý xuất nhập tồn, Đánh giá sản phẩm). Danh mục và Size & màu sắc mở từ trang Sản phẩm.
 * - Khách hàng & cặp đôi (Khách hàng, Cặp đôi đang yêu, Love Milestone, Quà tặng)
 * - Khuyến mãi & voucher (Voucher, Chương trình giảm giá)
 * - Yêu cầu custom (Yêu cầu custom, Mẫu khách đã làm)
 * - Nhân sự (Nhân viên, Lịch làm, Bảng công)
 * - Hệ thống (Cài đặt hệ thống, Thông báo)
 */
export const ADMIN_MENU_GROUPS = [
  {
    id: 'main-menu',
    items: [
      { name: 'Doanh thu', path: '/admin', icon: TrendingUp, end: true },
      {
        name: 'Bán hàng',
        id: 'sales-menu',
        icon: ReceiptText,
        children: [
          { name: 'Quản lý hóa đơn', path: '/admin/invoices', icon: ReceiptText },
          { name: 'Lịch sử ca', path: '/admin/shifts', icon: History },
          { name: 'Ví & giao dịch', path: '/admin/wallet', icon: Wallet },
        ],
      },
      {
        name: 'Sản phẩm & kho',
        id: 'catalog',
        icon: Package,
        children: [
          { name: 'Sản phẩm', path: '/admin/products', icon: PackageSearch },
          { name: 'Quản lý xuất nhập tồn', path: '/admin/inventory', icon: Boxes },
          { name: 'Đánh giá sản phẩm', path: '/admin/reviews', icon: MessageSquareText },
        ],
      },
      {
        name: 'Khách hàng & cặp đôi',
        id: 'customers-menu',
        icon: Users,
        children: [
          { name: 'Khách hàng', path: '/admin/customers', icon: Users },
          { name: 'Cặp đôi đang yêu', path: '/admin/couples', icon: Heart },
          { name: 'Love Milestone', path: '/admin/milestones', icon: CalendarHeart },
          { name: 'Quà tặng', path: '/admin/gifts', icon: Gift },
        ],
      },
      {
        name: 'Khuyến mãi & voucher',
        id: 'voucher-menu',
        icon: Tags,
        children: [
          { name: 'Voucher', path: '/admin/vouchers', icon: Tags },
          { name: 'Chương trình giảm giá', path: '/admin/promotions', icon: Percent },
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
        name: 'Nhân sự',
        id: 'staff-menu',
        icon: UserCheck,
        children: [
          { name: 'Nhân viên', path: '/admin/staff', icon: UserCheck },
          { name: 'Lịch làm', path: '/admin/schedules', icon: CalendarDays },
          { name: 'Bảng công', path: '/admin/timesheets', icon: ClipboardList },
        ],
      },
      {
        name: 'Hệ thống',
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
