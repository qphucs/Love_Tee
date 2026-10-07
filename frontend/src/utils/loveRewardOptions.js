import { Coins, Gift, Ticket } from 'lucide-react';

// Love Reward options shared by the customer and admin pages.

/** vouchers.discount_type */
export const DISCOUNT_TYPES = [
  { value: 'percent', label: 'Giảm %' },
  { value: 'fixed', label: 'Giảm tiền' },
  { value: 'free_shipping', label: 'Miễn phí ship' },
  { value: 'gift', label: 'Quà tặng' },
];

/** milestones.reward_type */
export const REWARD_TYPES = [
  { value: 'voucher', label: 'Voucher' },
  { value: 'points', label: 'Điểm chung' },
  { value: 'gift', label: 'Quà tặng (shop gửi)' },
];

export const REWARD_ICONS = { voucher: Ticket, points: Coins, gift: Gift };
