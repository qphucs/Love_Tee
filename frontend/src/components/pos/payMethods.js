import { Banknote, CreditCard, Landmark } from 'lucide-react';

/** Payment methods at the counter (payment_transactions.payment_method), in the order shown. */
export const PAY_METHODS = [
  { code: 'cash', label: 'Tiền mặt', icon: Banknote },
  { code: 'bank_transfer', label: 'Chuyển khoản', icon: Landmark },
  { code: 'card_pos', label: 'Thẻ (máy POS)', icon: CreditCard },
];
