import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Landmark, Loader2, SlidersHorizontal, Wallet, XCircle } from 'lucide-react';
import Modal from '../ui/Modal';
import NumberInput from '../ui/NumberInput';
import ErrorState from '../shared/ErrorState';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import adminWalletApi from '../../services/adminWalletApi';
import formatCurrency from '../../utils/formatCurrency';
import { BankStatusBadge, TransactionRow } from './walletUi';

/** "Điều chỉnh số dư": signed amount + reason, then a confirmation naming the new balance. */
const AdjustModal = ({ open, customer, balance, onClose, onDone }) => {
  const confirm = useConfirm();
  const [direction, setDirection] = useState('add');
  const [amount, setAmount] = useState(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const { guardClose, release } = useUnsavedChanges(open && Boolean(amount || reason));
  const close = guardClose(onClose);

  useEffect(() => {
    if (open) {
      setDirection('add');
      setAmount(null);
      setReason('');
      setError('');
    }
  }, [open]);

  const submit = async () => {
    if (!amount || amount <= 0) return setError('Vui lòng nhập số tiền lớn hơn 0');
    if (!reason.trim()) return setError('Vui lòng nhập lý do điều chỉnh');
    if (direction === 'take' && amount > balance) return setError(`Không trừ quá số dư hiện có (${formatCurrency(balance)})`);
    const signed = direction === 'add' ? amount : -amount;
    const ok = await confirm({
      title: `${direction === 'add' ? 'Cộng' : 'Trừ'} ${formatCurrency(amount)} ${direction === 'add' ? 'vào' : 'khỏi'} ví của ${customer.fullName}?`,
      message: `Số dư: ${formatCurrency(balance)} → ${formatCurrency(balance + signed)}.`,
      details: [`Lý do: ${reason.trim()}`, 'Ghi vào sổ ví với tên của bạn và báo cho khách.'],
      confirmText: direction === 'add' ? 'Cộng tiền' : 'Trừ tiền',
      tone: direction === 'take' ? 'danger' : 'default',
      onConfirm: () => adminWalletApi.adjust(customer.customerId, signed, reason.trim()),
    });
    if (ok) {
      release();
      onDone();
    }
    return undefined;
  };

  return (
    <Modal open={open} title="Điều chỉnh số dư ví" size="sm" onClose={close}
      description="Chỉ dùng để sửa sai hoặc tặng tiền; tất cả thay đổi đều được ghi sổ."
      footer={(
        <>
          <button type="button" onClick={close} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Đóng</button>
          <button type="button" onClick={submit} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold hover:bg-primary-700">Tiếp tục</button>
        </>
      )}>
      <div className="space-y-4 text-sm">
        <div className="flex gap-2" role="radiogroup" aria-label="Cộng hay trừ">
          {[['add', 'Cộng tiền'], ['take', 'Trừ tiền']].map(([value, label]) => (
            <button key={value} type="button" role="radio" aria-checked={direction === value} onClick={() => setDirection(value)}
              className={`flex-1 h-10 rounded-xl border font-semibold ${direction === value ? 'border-primary-400 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'}`}>
              {label}
            </button>
          ))}
        </div>
        <label className="block">
          <span className="block font-medium text-gray-700 mb-1">Số tiền</span>
          <NumberInput value={amount} onValueChange={(value) => { setAmount(value); setError(''); }} suffix="₫" min={1}
            label="Số tiền" className="input-field" />
        </label>
        <label className="block">
          <span className="block font-medium text-gray-700 mb-1">Lý do (bắt buộc, khách nhìn thấy)</span>
          <input value={reason} maxLength={255} onChange={(event) => { setReason(event.target.value); setError(''); }}
            placeholder="VD: Hoàn phí ship do shop giao trễ" className="input-field" />
        </label>
        {error && <p role="alert" className="text-red-600">{error}</p>}
      </div>
    </Modal>
  );
};

/**
 * Ví LoveTee and linked bank accounts of a customer, in the admin customer drawer: balance and totals, last lines,
 * "Điều chỉnh", full account numbers with "Xác minh" / "Từ chối".
 */
const CustomerWalletSection = ({ customer }) => {
  const confirm = useConfirm();
  const toast = useToast();
  const [wallet, setWallet] = useState(null);
  const [error, setError] = useState(null);
  const [adjusting, setAdjusting] = useState(false);

  const load = useCallback(() => {
    setError(null);
    adminWalletApi.customerWallet(customer.customerId).then(setWallet).catch(setError);
  }, [customer.customerId]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = (account, status) => confirm({
    title: status === 'verified' ? 'Xác nhận tài khoản ngân hàng?' : 'Từ chối tài khoản ngân hàng?',
    message: `${account.bankName} ${account.accountNumber} · ${account.accountHolder}`,
    details: [status === 'verified'
      ? 'Chỉ xác nhận khi đã kiểm tra tên chủ tài khoản đúng là khách. Tài khoản đã xác minh nhận được tiền rút.'
      : 'Khách sẽ phải liên kết lại tài khoản khác.'],
    confirmText: status === 'verified' ? 'Xác minh' : 'Từ chối',
    tone: status === 'verified' ? 'default' : 'danger',
    onConfirm: async () => {
      await adminWalletApi.decideBankAccount(customer.customerId, account.bankAccountId, status);
      toast.success(status === 'verified' ? 'Đã xác minh tài khoản' : 'Đã từ chối tài khoản');
      load();
    },
  });

  if (error) return <ErrorState title="Không tải được ví" message={error.message} onRetry={load} />;
  if (!wallet) return <p className="text-gray-500 inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Đang tải ví...</p>;

  const balance = Number(wallet.balance);
  return (
    <>
      <section>
        <div className="flex items-center justify-between gap-3 mb-2">
          <h3 className="font-semibold text-gray-900 flex items-center gap-2"><Wallet className="w-4 h-4" /> Ví LoveTee</h3>
          <button type="button" onClick={() => setAdjusting(true)}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5" /> Điều chỉnh
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            ['Số dư', formatCurrency(balance)],
            ['Đã nạp', formatCurrency(wallet.totalTopup)],
            ['Đã rút', formatCurrency(wallet.totalWithdrawn)],
            ['Rút đang chờ', wallet.pendingWithdrawalCount],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-gray-50 p-3">
              <p className="text-xs text-gray-500">{label}</p>
              <p className="font-bold text-gray-900 tabular-nums">{value}</p>
            </div>
          ))}
        </div>
        {wallet.recentTransactions.length === 0 ? <p className="mt-2 text-gray-500">Ví chưa có giao dịch.</p> : (
          <ul className="mt-2 divide-y divide-gray-100 border border-gray-100 rounded-xl px-3">
            {wallet.recentTransactions.map((transaction) => <TransactionRow key={transaction.transactionId} transaction={transaction} />)}
          </ul>
        )}
      </section>

      <section>
        <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-2"><Landmark className="w-4 h-4" /> Tài khoản ngân hàng ({wallet.bankAccounts.length})</h3>
        {wallet.bankAccounts.length === 0 ? <p className="text-gray-500">Chưa liên kết tài khoản ngân hàng.</p> : (
          <ul className="space-y-2">
            {wallet.bankAccounts.map((account) => (
              <li key={account.bankAccountId} className="border border-gray-100 rounded-xl p-3 flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{account.bankName} · <span className="font-mono">{account.accountNumber}</span>
                    {account.isDefault && <span className="ml-2 text-xs bg-primary-50 text-primary-600 px-2 py-0.5 rounded-full">Mặc định</span>}</p>
                  <p className="text-xs text-gray-500">{account.accountHolder}</p>
                </div>
                <BankStatusBadge account={account} />
                {account.status !== 'verified' && (
                  <button type="button" onClick={() => decide(account, 'verified')} aria-label={`Xác minh ${account.bankName} ${account.accountNumber}`}
                    className="p-1.5 rounded-lg text-green-700 hover:bg-green-50"><CheckCircle2 className="w-4 h-4" /></button>
                )}
                {account.status !== 'rejected' && (
                  <button type="button" onClick={() => decide(account, 'rejected')} aria-label={`Từ chối ${account.bankName} ${account.accountNumber}`}
                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"><XCircle className="w-4 h-4" /></button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <AdjustModal open={adjusting} customer={customer} balance={balance} onClose={() => setAdjusting(false)}
        onDone={() => { setAdjusting(false); toast.success('Đã điều chỉnh ví'); load(); }} />
    </>
  );
};

export default CustomerWalletSection;
