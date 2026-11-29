import { useEffect, useMemo, useState } from 'react';
import { Landmark, Receipt, Wallet } from 'lucide-react';
import Modal from '../ui/Modal';
import useConfirm from '../../hooks/useConfirm';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import adminWalletApi from '../../services/adminWalletApi';
import { formatCurrency } from '../../utils/formatCurrency';

const BANK_BINS = {
  VCB: '970436',
  VIETCOMBANK: '970436',
  TCB: '970407',
  TECHCOMBANK: '970407',
  MB: '970422',
  MBBANK: '970422',
  ACB: '970416',
  VPB: '970432',
  VPBANK: '970432',
  TPB: '970423',
  TPBANK: '970423',
  BIDV: '970418',
  CTG: '970415',
};

/**
 * Refund of a completed invoice (admin): how the money goes back. "Hoàn vào ví" = everything paid goes to the
 * customer's Ví LoveTee; "Chuyển khoản" = the shop transferred it to a verified account of the customer (bank
 * reference required); "Chỉ ghi nhận" = given back outside the system (cash at the counter...). The part paid from
 * the wallet always returns to the wallet. A confirmation naming the amounts comes before the request.
 * onSubmit(body) sends { status: 'refunded', note, refundMethod, refundBankAccountId, refundTransferReference }.
 */
const RefundModal = ({ open, detail, onClose, onSubmit }) => {
  const confirm = useConfirm();
  const invoice = detail?.invoice;
  const customerId = detail?.customer?.customerId;
  const [method, setMethod] = useState(customerId ? 'wallet' : 'record');
  const [accounts, setAccounts] = useState(null);
  const [bankAccountId, setBankAccountId] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const { guardClose, release } = useUnsavedChanges(open && Boolean(note || reference));
  const close = guardClose(onClose);

  useEffect(() => {
    if (!open) return;
    setMethod(customerId ? 'wallet' : 'record');
    setBankAccountId('');
    setReference('');
    setNote('');
    setError('');
    setAccounts(null);
    if (customerId) adminWalletApi.bankAccounts(customerId).then(setAccounts).catch(() => setAccounts([]));
  }, [open, customerId]);

  const { walletPaid, otherPaid } = useMemo(() => {
    const success = (detail?.payments || []).filter((payment) => payment.status === 'success');
    return {
      walletPaid: success.filter((payment) => payment.method === 'wallet').reduce((sum, payment) => sum + Number(payment.amount), 0),
      otherPaid: success.filter((payment) => payment.method !== 'wallet').reduce((sum, payment) => sum + Number(payment.amount), 0),
    };
  }, [detail]);
  const verified = (accounts || []).filter((account) => account.status === 'verified');
  const chosen = verified.find((account) => String(account.bankAccountId) === String(bankAccountId));

  const submit = async () => {
    if (!note.trim()) return setError('Vui lòng nhập lý do hoàn tiền');
    if (method === 'bank_transfer' && otherPaid > 0 && !chosen) return setError('Chọn tài khoản đã xác minh của khách');
    if (method === 'bank_transfer' && otherPaid > 0 && !reference.trim()) return setError('Nhập mã giao dịch chuyển khoản');
    const lines = method === 'wallet'
      ? [`${formatCurrency(walletPaid + otherPaid)} vào Ví LoveTee của khách.`]
      : [
        walletPaid > 0 && `${formatCurrency(walletPaid)} (phần trả bằng ví) về Ví LoveTee.`,
        method === 'bank_transfer' && otherPaid > 0 && `${formatCurrency(otherPaid)} đã chuyển tới ${chosen.bankName} ${chosen.accountNumber} – mã GD ${reference.trim()}.`,
        method === 'record' && otherPaid > 0 && `${formatCurrency(otherPaid)} đã hoàn ngoài hệ thống (ghi nhận).`,
      ].filter(Boolean);
    const ok = await confirm({
      title: `Hoàn tiền đơn ${invoice.invoiceCode}?`,
      message: 'Đơn chuyển sang "Đã hoàn tiền". Hàng không tự nhập lại kho.',
      details: [...lines, `Lý do: ${note.trim()}`],
      confirmText: 'Hoàn tiền',
      tone: 'danger',
      onConfirm: () => onSubmit({
        status: 'refunded',
        note: note.trim(),
        carrierName: null,
        trackingCode: null,
        refundMethod: method === 'record' ? null : method,
        refundBankAccountId: method === 'bank_transfer' && chosen ? chosen.bankAccountId : null,
        refundTransferReference: method === 'bank_transfer' ? reference.trim() || null : null,
      }),
    });
    if (ok) {
      release();
      onClose(true);
    }
    return undefined;
  };

  if (!invoice) return null;
  const options = [
    customerId && { value: 'wallet', icon: Wallet, title: 'Hoàn vào Ví LoveTee', text: 'Khách dùng được ngay hoặc rút về ngân hàng.' },
    customerId && { value: 'bank_transfer', icon: Landmark, title: 'Chuyển khoản', text: 'Shop đã chuyển tới tài khoản đã xác minh của khách.' },
    { value: 'record', icon: Receipt, title: 'Chỉ ghi nhận', text: 'Đã hoàn ngoài hệ thống (vd. tiền mặt tại quầy).' },
  ].filter(Boolean);

  return (
    <Modal open={open} title={`Hoàn tiền đơn ${invoice.invoiceCode}`} size="md" onClose={close}
      description={`Đã thu: ${formatCurrency(walletPaid + otherPaid)}${walletPaid > 0 ? ` (trong đó ${formatCurrency(walletPaid)} trả bằng ví, luôn hoàn về ví)` : ''}.`}
      footer={(
        <>
          <button type="button" onClick={close} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Đóng</button>
          <button type="button" onClick={submit} className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700">Tiếp tục</button>
        </>
      )}>
      <div className="space-y-4 text-sm">
        <fieldset className="space-y-2">
          <legend className="font-medium text-gray-700 mb-1">Cách hoàn tiền</legend>
          {options.map(({ value, icon: Icon, title, text }) => (
            <label key={value} className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer ${method === value ? 'border-primary-400 bg-primary-50/60' : 'border-gray-200'}`}>
              <input type="radio" name="refundMethod" className="mt-1 accent-primary-600" checked={method === value}
                onChange={() => { setMethod(value); setError(''); }} />
              <Icon className="w-5 h-5 text-gray-500 mt-0.5" />
              <span><span className="block font-semibold text-gray-900">{title}</span><span className="block text-xs text-gray-500">{text}</span></span>
            </label>
          ))}
        </fieldset>
        {method === 'bank_transfer' && (
          <div className="space-y-3 rounded-xl bg-gray-50 p-3">
            {accounts === null ? <p className="text-gray-500">Đang tải tài khoản của khách...</p>
              : verified.length === 0 ? <p className="text-amber-700">Khách chưa có tài khoản ngân hàng đã xác minh. Chọn cách khác hoặc xác minh trong hồ sơ khách.</p> : (
                <label className="block">
                  <span className="block font-medium text-gray-700 mb-1">Tài khoản nhận</span>
                  <select value={bankAccountId} onChange={(event) => { setBankAccountId(event.target.value); setError(''); }} className="input-field">
                    <option value="">Chọn tài khoản</option>
                    {verified.map((account) => (
                      <option key={account.bankAccountId} value={account.bankAccountId}>
                        {account.bankName} · {account.accountNumber} · {account.accountHolder}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            {chosen && otherPaid > 0 && (
              <div className="rounded-xl border border-pink-100 bg-white p-3 flex flex-col sm:flex-row items-center gap-3">
                <img
                  src={`https://api.vietqr.io/image/${BANK_BINS[String(chosen.bankCode || chosen.bankName || '').toUpperCase().split(/\s+/)[0]] || '970436'}-${chosen.accountNumber || '000000'}-compact.jpg?amount=${Math.round(otherPaid)}&addInfo=${encodeURIComponent(`HOAN TIEN ${invoice.invoiceCode}`)}&accountName=${encodeURIComponent(chosen.accountHolder || '')}`}
                  alt={`QR hoàn tiền cho ${chosen.accountHolder}`}
                  className="w-28 h-28 rounded-lg border border-gray-200 bg-white object-contain shrink-0"
                />
                <div className="text-xs space-y-1 min-w-0 flex-1">
                  <p className="font-semibold text-gray-900">QR chuyển hoàn tiền cho khách</p>
                  <p><span className="text-gray-500">Ngân hàng:</span> <b>{chosen.bankName}</b></p>
                  <p><span className="text-gray-500">STK:</span> <b className="font-mono">{chosen.accountNumber || chosen.accountNumberMasked}</b></p>
                  <p><span className="text-gray-500">Số tiền hoàn:</span> <b className="text-primary-600">{formatCurrency(otherPaid)}</b></p>
                  <p><span className="text-gray-500">Nội dung:</span> <b className="font-mono">HOAN TIEN {invoice.invoiceCode}</b></p>
                </div>
              </div>
            )}
            <label className="block">
              <span className="block font-medium text-gray-700 mb-1">Mã giao dịch chuyển khoản</span>
              <input value={reference} maxLength={100} onChange={(event) => { setReference(event.target.value); setError(''); }}
                placeholder="VD: FT26294xxxx" className="input-field font-mono" />
            </label>
          </div>
        )}
        <label className="block">
          <span className="block font-medium text-gray-700 mb-1">Lý do hoàn tiền (bắt buộc)</span>
          <input value={note} maxLength={1000} onChange={(event) => { setNote(event.target.value); setError(''); }}
            placeholder="VD: Áo lỗi in, khách trả hàng" className="input-field" />
        </label>
        {error && <p role="alert" className="text-red-600">{error}</p>}
      </div>
    </Modal>
  );
};

export default RefundModal;
