import { Wallet } from 'lucide-react';
import { Badge } from '../ui';
import formatCurrency from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import { TRANSACTION_TYPES } from './walletConstants';

const TOPUP_VARIANTS = { pending: 'warning', completed: 'success', expired: 'neutral', cancelled: 'neutral', mismatch: 'danger' };
const WITHDRAWAL_VARIANTS = { pending: 'warning', approved: 'warning', completed: 'success', rejected: 'danger', cancelled: 'neutral' };
const BANK_VARIANTS = { pending_verification: 'warning', verified: 'success', rejected: 'danger' };

export const TopupBadge = ({ topup }) => <Badge variant={TOPUP_VARIANTS[topup.status] || 'neutral'} dot>{topup.statusLabel}</Badge>;
export const WithdrawalBadge = ({ withdrawal }) => (
  <Badge variant={WITHDRAWAL_VARIANTS[withdrawal.status] || 'neutral'} dot>{withdrawal.statusLabel}</Badge>
);
export const BankStatusBadge = ({ account }) => <Badge variant={BANK_VARIANTS[account.status] || 'neutral'} dot>{account.statusLabel}</Badge>;

/** Signed amount: money in shows "+", money out "−"; the sign carries the meaning, not only the color. */
export const SignedAmount = ({ value, className = '' }) => {
  const amount = Number(value) || 0;
  return (
    <span className={`font-semibold tabular-nums ${amount > 0 ? 'text-success-700' : 'text-warm-900'} ${className}`}>
      {amount > 0 ? '+' : '−'}{formatCurrency(Math.abs(amount))}
    </span>
  );
};

/** One line of the wallet ledger. */
export const TransactionRow = ({ transaction }) => {
  const Icon = TRANSACTION_TYPES.find((type) => type.value === transaction.type)?.icon || Wallet;
  const incoming = Number(transaction.amount) > 0;
  return (
    <li className="flex items-center gap-3 py-3">
      <span className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${incoming ? 'bg-success-50 text-success-700' : 'bg-warm-100 text-warm-700'}`}>
        <Icon className="w-5 h-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-warm-900 truncate">
          {transaction.typeLabel}
          {transaction.referenceCode && <span className="font-mono text-xs text-warm-500 ml-2">{transaction.referenceCode}</span>}
        </p>
        <p className="text-xs text-warm-500 truncate">{formatDateTime(transaction.createdAt, { seconds: false })}{transaction.note ? ` · ${transaction.note}` : ''}</p>
      </div>
      <div className="text-right shrink-0">
        <SignedAmount value={transaction.amount} />
        <p className="text-xs text-warm-500 tabular-nums">Số dư {formatCurrency(transaction.balanceAfter)}</p>
      </div>
    </li>
  );
};
