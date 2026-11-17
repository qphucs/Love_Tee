import { ArrowDownLeft, ArrowUpRight, RotateCcw, ShoppingBag, SlidersHorizontal, Undo2 } from 'lucide-react';

/** Ledger types: icon of each line and the filter list of the history. */
export const TRANSACTION_TYPES = [
  { value: 'topup', label: 'Nạp tiền', icon: ArrowDownLeft },
  { value: 'withdraw', label: 'Rút tiền', icon: ArrowUpRight },
  { value: 'withdraw_reversal', label: 'Hoàn tiền rút', icon: Undo2 },
  { value: 'payment_out', label: 'Thanh toán đơn hàng', icon: ShoppingBag },
  { value: 'payment_reversal', label: 'Hoàn tiền đơn huỷ', icon: RotateCcw },
  { value: 'refund_in', label: 'Shop hoàn tiền', icon: RotateCcw },
  { value: 'admin_adjust', label: 'Điều chỉnh', icon: SlidersHorizontal },
];

/** Quick amounts of the top-up form. */
export const QUICK_AMOUNTS = [100000, 200000, 500000, 1000000, 2000000];
