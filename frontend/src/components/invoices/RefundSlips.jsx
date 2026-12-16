import { Landmark, Wallet } from 'lucide-react';
import MoneyText from '../shared/MoneyText';
import { formatDateTime } from '../../utils/formatDate';

/** Money given back for an order: Ví LoveTee (done at once) or bank transfer (waiting for the shop, then done). */
const RefundSlips = ({ refunds, className = '' }) => {
  if (!refunds?.length) return null;
  return (
    <section className={`bg-white rounded-3xl border border-gray-100 p-6 text-sm ${className}`}>
      <h2 className="font-semibold text-gray-900 mb-3">Hoàn tiền</h2>
      <ul className="space-y-3">
        {refunds.map((refund) => {
          const bank = refund.method === 'bank_transfer';
          const Icon = bank ? Landmark : Wallet;
          return (
            <li key={refund.refundId} className="flex gap-3">
              <Icon className="w-4 h-4 mt-0.5 text-primary-600 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2">
                  <span className="font-medium text-gray-900">{bank ? `${refund.bankName} ${refund.accountNumber}` : 'Ví LoveTee'}</span>
                  <MoneyText value={refund.amount} className="font-semibold shrink-0" />
                </div>
                <p className={`text-xs ${refund.status === 'pending' ? 'text-amber-700' : 'text-emerald-700'}`}>
                  {refund.statusLabel}
                  {refund.transferReference && ` · mã GD ${refund.transferReference}`}
                </p>
                <p className="text-xs text-gray-400">
                  {refund.refundCode} · {formatDateTime(refund.completedAt || refund.createdAt, { seconds: false })}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default RefundSlips;
