import { Banknote, Landmark } from 'lucide-react';

/**
 * Payment methods at the counter (payment_transactions.payment_method), in the order shown. Card (card_pos) is no
 * longer taken; older invoices paid by card keep their label (invoiceLabels).
 */
export const PAY_METHODS = [
  { code: 'cash', label: 'Tiền mặt', icon: Banknote },
  { code: 'bank_transfer', label: 'Chuyển khoản', icon: Landmark },
];
