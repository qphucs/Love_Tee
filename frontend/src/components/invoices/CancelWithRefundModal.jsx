import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Landmark, Wallet } from 'lucide-react';
import Modal from '../ui/Modal';
import { Button } from '../ui';
import { formatCurrency } from '../../utils/formatCurrency';

/**
 * "Huỷ đơn" of an order already paid by bank transfer: the reason and where the money goes back.
 * Ví LoveTee = credited at once; bank = to a verified account, the shop transfers by hand (a refund slip waits).
 * The part paid from the wallet always returns to the wallet.
 *
 * loadAccounts() → [{ bankAccountId, bankName, accountNumber | accountNumberMasked, accountHolder, status }]
 * shop: the admin may also enter the bank reference of a transfer already made.
 * onSubmit({ reason, refundMethod, refundBankAccountId, refundTransferReference }) – throws to keep the window open.
 */
const CancelWithRefundModal = ({
  open, code, paidOutsideWallet, walletAmount = 0, reasons, loadAccounts, shop = false, onClose, onSubmit,
}) => {
  const [reason, setReason] = useState('');
  const [other, setOther] = useState('');
  const [method, setMethod] = useState('wallet');
  const [accounts, setAccounts] = useState(null);
  const [bankAccountId, setBankAccountId] = useState('');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    loadAccounts().then((list) => { if (alive) setAccounts(list || []); }).catch(() => { if (alive) setAccounts([]); });
    return () => { alive = false; };
  }, [open, loadAccounts]);

  const verified = (accounts || []).filter((account) => account.status === 'verified');
  const chosenReason = reason === '__other' ? other.trim() : reason;

  const submit = async () => {
    if (!chosenReason) return setError(reason === '__other' ? 'Vui lòng nhập lý do huỷ đơn' : 'Vui lòng chọn lý do huỷ đơn');
    if (method === 'bank_transfer' && !bankAccountId) return setError('Chọn tài khoản ngân hàng nhận tiền');
    setSaving(true);
    setError('');
    try {
      await onSubmit({
        reason: chosenReason,
        refundMethod: method,
        refundBankAccountId: method === 'bank_transfer' ? Number(bankAccountId) : null,
        refundTransferReference: shop && method === 'bank_transfer' && reference.trim() ? reference.trim() : null,
      });
    } catch (err) {
      setError(err?.message || 'Không huỷ được đơn');
    } finally {
      setSaving(false);
    }
  };

  const option = (value, Icon, title, hint, disabled = false) => (
    <label className={`flex items-start gap-3 rounded-xl border p-3 ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${method === value ? 'border-primary-400 bg-primary-50/60' : 'border-gray-200'}`}>
      <input type="radio" name="refundDestination" className="mt-1 accent-primary-600" checked={method === value} disabled={disabled}
        onChange={() => { setMethod(value); setError(''); }} />
      <Icon className="w-4 h-4 mt-0.5 text-primary-600 shrink-0" />
      <span>
        <span className="block text-sm font-semibold text-gray-900">{title}</span>
        <span className="block text-xs text-gray-500">{hint}</span>
      </span>
    </label>
  );

  return (
    <Modal open={open} onClose={onClose} closeDisabled={saving} size="md" title={`Huỷ đơn ${code}?`}
      description="Đơn đã huỷ không khôi phục được. Voucher còn hạn được trả lại."
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Không huỷ</Button>
          <Button variant="danger" onClick={submit} loading={saving}>Huỷ đơn</Button>
        </>
      )}>
      <div className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-gray-700 mb-1">Lý do huỷ <span className="text-red-500">*</span></legend>
          <div className="flex flex-wrap gap-2">
            {[...reasons, '__other'].map((item) => (
              <button key={item} type="button" onClick={() => { setReason(item); setError(''); }}
                className={`px-3 py-1.5 rounded-full border text-xs font-medium ${reason === item ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
                {item === '__other' ? 'Lý do khác' : item}
              </button>
            ))}
          </div>
          {reason === '__other' && (
            <input value={other} onChange={(event) => setOther(event.target.value)} maxLength={200} aria-label="Lý do khác"
              placeholder="Nhập lý do" className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm" />
          )}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-gray-700 mb-1">
            Nhận lại {formatCurrency(paidOutsideWallet)} đã chuyển khoản về đâu?
          </legend>
          {option('wallet', Wallet, 'Ví LoveTee', 'Cộng vào ví ngay, dùng mua đơn sau hoặc rút về ngân hàng.')}
          {option('bank_transfer', Landmark, 'Tài khoản ngân hàng',
            shop ? 'Shop chuyển khoản về tài khoản đã xác minh của khách.' : 'Shop chuyển khoản về tài khoản đã xác minh của bạn, thường trong 1–3 ngày làm việc.',
            accounts !== null && verified.length === 0)}
          {accounts !== null && verified.length === 0 && (
            <p className="text-xs text-gray-500">
              {shop ? 'Khách chưa có tài khoản ngân hàng đã xác minh.' : (
                <>Bạn chưa có tài khoản ngân hàng đã xác minh. <Link to="/me/bank-accounts" className="text-primary-700 font-semibold underline">Liên kết tài khoản</Link></>
              )}
            </p>
          )}
          {method === 'bank_transfer' && (
            <select value={bankAccountId} onChange={(event) => { setBankAccountId(event.target.value); setError(''); }}
              aria-label="Tài khoản nhận tiền" className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
              <option value="">Chọn tài khoản nhận tiền</option>
              {verified.map((account) => (
                <option key={account.bankAccountId} value={account.bankAccountId}>
                  {account.bankName} · {account.accountNumber || account.accountNumberMasked} · {account.accountHolder}
                </option>
              ))}
            </select>
          )}
          {shop && method === 'bank_transfer' && (
            <input value={reference} onChange={(event) => setReference(event.target.value)} maxLength={100}
              aria-label="Mã giao dịch" placeholder="Mã GD (nếu đã chuyển xong, để trống nếu chưa chuyển)"
              className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm" />
          )}
          {walletAmount > 0 && (
            <p className="text-xs text-gray-500">Phần {formatCurrency(walletAmount)} trả bằng Ví LoveTee luôn được hoàn về ví.</p>
          )}
        </fieldset>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
};

export default CancelWithRefundModal;
