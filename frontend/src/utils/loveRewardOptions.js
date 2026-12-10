import { Coins, Gift, Ticket } from 'lucide-react';

// Love Reward options shared by the customer and admin pages.

/** vouchers.discount_type */
export const DISCOUNT_TYPES = [
  { value: 'percent', label: 'Giảm %' },
  { value: 'fixed', label: 'Giảm tiền' },
  { value: 'free_shipping', label: 'Miễn phí ship' },
  { value: 'gift', label: 'Quà tặng' },
];

/** The 3 groups of vouchers (customers see them as separate kinds; one voucher of each group per order). */
export const VOUCHER_GROUPS = [
  { value: 'discount', label: 'Giảm giá đơn hàng', short: 'Giảm giá', types: ['percent', 'fixed'] },
  { value: 'shipping', label: 'Miễn phí vận chuyển', short: 'Miễn phí ship', types: ['free_shipping'] },
  { value: 'gift', label: 'Quà tặng', short: 'Quà tặng', types: ['gift'] },
];

export const groupOfType = (type) => VOUCHER_GROUPS.find((group) => group.types.includes(type))?.value || 'discount';

/** Colours of the group badges (wine × cream style). */
export const GROUP_TONES = {
  discount: 'bg-primary-50 text-primary-700',
  shipping: 'bg-sky-50 text-sky-700',
  gift: 'bg-amber-50 text-amber-800',
};

/** vouchers.channel */
export const VOUCHER_CHANNELS = [
  { value: 'all', label: 'Online và tại cửa hàng' },
  { value: 'online', label: 'Chỉ mua online' },
  { value: 'pos', label: 'Chỉ tại cửa hàng' },
];

/** milestones.reward_type */
export const REWARD_TYPES = [
  { value: 'voucher', label: 'Voucher' },
  { value: 'points', label: 'Điểm chung' },
  { value: 'gift', label: 'Quà tặng (shop gửi)' },
];

export const REWARD_ICONS = { voucher: Ticket, points: Coins, gift: Gift };
