import {
  Award, BarChart3, Bell, Gift, Heart, KeyRound, LayoutDashboard, Landmark, MapPin, Package, Paintbrush, UserRound, Wallet,
} from 'lucide-react';

/**
 * Menu of "Tài khoản của tôi", grouped by purpose. `soon`: not built yet (shown disabled); `external`: an existing
 * page outside the account layout (moved into it in a later phase).
 */
export const ACCOUNT_MENU = [
  {
    group: 'Tài khoản',
    items: [
      { key: 'overview', label: 'Tổng quan', to: '/me', icon: LayoutDashboard, end: true },
      { key: 'profile', label: 'Hồ sơ', to: '/me/profile', icon: UserRound },
      { key: 'addresses', label: 'Sổ địa chỉ', to: '/me/addresses', icon: MapPin },
      { key: 'password', label: 'Đổi mật khẩu', to: '/me/password', icon: KeyRound },
    ],
  },
  {
    group: 'Ví & ngân hàng',
    items: [
      { key: 'wallet', label: 'Ví LoveTee', to: '/me/wallet', icon: Wallet },
      { key: 'bank', label: 'Tài khoản ngân hàng', to: '/me/bank-accounts', icon: Landmark },
      { key: 'spending', label: 'Thống kê chi tiêu', to: '/me/spending', icon: BarChart3 },
    ],
  },
  {
    group: 'Mua sắm',
    items: [
      { key: 'orders', label: 'Đơn mua', to: '/me/orders', icon: Package },
      { key: 'points', label: 'Tích điểm & Nhiệm vụ', to: '/me/points', icon: Award },
      { key: 'vouchers', label: 'Kho voucher', to: '/me/vouchers', icon: Gift },
      { key: 'custom', label: 'Yêu cầu custom', to: '/me/custom', icon: Paintbrush },
    ],
  },
  {
    group: 'Couple',
    items: [{ key: 'couple', label: 'Hồ sơ couple', to: '/me/couple', icon: Heart }],
  },
  {
    group: null,
    items: [{ key: 'notifications', label: 'Thông báo', to: '/me/notifications', icon: Bell }],
  },
];

export const ACCOUNT_ITEMS = ACCOUNT_MENU.flatMap((section) => section.items);

/** The menu entry of the current path (longest match); /me/overview is the overview opened from the phone menu. */
export const currentAccountItem = (pathname) => (pathname === '/me/overview' ? ACCOUNT_ITEMS[0] : ACCOUNT_ITEMS
  .filter((item) => !item.external && (item.end ? pathname === item.to : pathname.startsWith(item.to)))
  .sort((a, b) => b.to.length - a.to.length)[0] || null);
