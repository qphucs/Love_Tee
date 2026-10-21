import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wallet } from 'lucide-react';
import { MoneyInput } from '../ui/NumberInput';
import formatCurrency from '../../utils/formatCurrency';
import { walletApi } from '../../services/walletApi';

/**
 * "Dùng Ví LoveTee" at checkout: part or all of the order from the wallet, the rest with the chosen method.
 * value = wallet amount (0 = not used); onChange(amount). The backend checks the balance again under a lock.
 */
const WalletPaymentBox = ({ total, value, onChange }) => {
  const [balance, setBalance] = useState(null);

  useEffect(() => {
    walletApi.overview({ silent: true }).then((wallet) => setBalance(Number(wallet.balance))).catch(() => setBalance(null));
  }, []);

  if (balance === null) return null;
  const usable = Math.min(balance, Number(total) || 0);
  const used = value > 0;

  if (balance <= 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-warm-200 p-4">
        <Wallet className="w-6 h-6 text-warm-400 shrink-0" />
        <p className="flex-1 text-sm text-warm-600">Ví LoveTee đang trống. Nạp tiền để lần sau thanh toán trong một chạm, hoàn tiền về ví ngay khi đơn bị huỷ.</p>
        <Link to="/me/wallet/topup" className="text-sm font-semibold text-primary-600 hover:text-primary-700 whitespace-nowrap">Nạp tiền</Link>
      </div>
    );
  }

  return (
    <div className={`rounded-xl border-2 p-4 transition ${used ? 'border-primary-400 bg-primary-50/50' : 'border-warm-100'}`}>
      <label className="flex items-center gap-3 cursor-pointer">
        <input type="checkbox" className="w-4 h-4 accent-primary-600" checked={used}
          onChange={(event) => onChange(event.target.checked ? usable : 0)} />
        <span className="flex-1">
          <span className="block font-semibold text-warm-900">Dùng Ví LoveTee</span>
          <span className="block text-xs text-warm-500">Số dư {formatCurrency(balance)} · trừ ngay khi đặt, hoàn về ví nếu đơn bị huỷ</span>
        </span>
        <Wallet className="w-6 h-6 text-primary-600" />
      </label>
      {used && (
        <div className="mt-3 pl-7 space-y-1.5">
          <div className="flex gap-2 items-start">
            <MoneyInput value={value} onValueChange={(amount) => onChange(Math.min(amount || 0, usable))} min={1} max={usable}
              label="Số tiền dùng ví" wrapperClassName="flex-1" className="input-field" aria-label="Số tiền dùng ví" />
            <button type="button" onClick={() => onChange(usable)}
              className="h-10 px-3 rounded-lg border border-warm-200 text-sm font-semibold text-warm-700 hover:border-primary-300">Tối đa</button>
          </div>
          <p className="text-xs text-warm-500">Tối đa {formatCurrency(usable)}. Phần còn lại thanh toán theo phương thức bạn chọn bên dưới.</p>
        </div>
      )}
    </div>
  );
};

export default WalletPaymentBox;
