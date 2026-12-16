import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Modal from '../ui/Modal';
import { Button } from '../ui';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import returnRequestApi from '../../services/returnRequestApi';
import { bankAccountApi } from '../../services/walletApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate } from '../../utils/formatDate';

const REASONS = [
  ['defective', 'Hàng lỗi / hỏng'],
  ['wrong_item', 'Giao sai hàng'],
  ['change_mind', 'Đổi ý / không vừa'],
];
const MAX_PHOTOS = 5;

const RequestForm = ({ invoiceId, state, onClose, onSent }) => {
  const [qty, setQty] = useState({});
  const [reasonType, setReasonType] = useState('');
  const [reason, setReason] = useState('');
  const [photos, setPhotos] = useState([]);
  const [method, setMethod] = useState('wallet');
  const [bankAccountId, setBankAccountId] = useState('');
  const [accounts, setAccounts] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    bankAccountApi.list().then((list) => setAccounts((list || []).filter((item) => item.status === 'verified'))).catch(() => {});
  }, []);

  const shopFault = reasonType !== '' && reasonType !== 'change_mind';
  const picked = state.lines.filter((line) => Number(qty[line.invoiceDetailId]) > 0 && (shopFault || !line.custom));
  const estimate = picked.reduce((sum, line) => sum + Number(line.unitValue) * Number(qty[line.invoiceDetailId]), 0);

  const submit = async () => {
    if (!reasonType) return setError('Chọn lý do trả hàng');
    if (!picked.length) return setError('Chọn ít nhất một món muốn trả');
    if (!reason.trim()) return setError('Vui lòng mô tả lý do');
    if (shopFault && !photos.length) return setError('Vui lòng gửi ít nhất 1 ảnh chụp lỗi');
    if (method === 'bank_transfer' && !bankAccountId) return setError('Chọn tài khoản nhận tiền');
    setSaving(true);
    setError('');
    try {
      await returnRequestApi.create(invoiceId, {
        lines: picked.map((line) => ({ invoiceDetailId: line.invoiceDetailId, quantity: Number(qty[line.invoiceDetailId]) })),
        reasonType, reason: reason.trim(), refundMethod: method,
        refundBankAccountId: method === 'bank_transfer' ? Number(bankAccountId) : null,
      }, photos);
      onSent();
    } catch (err) {
      setError(err.message || 'Không gửi được yêu cầu');
    } finally {
      setSaving(false);
    }
  };

  const field = 'w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white';
  return (
    <Modal open onClose={onClose} closeDisabled={saving} size="lg" title="Yêu cầu trả hàng"
      description={state.deadline ? `Hạn gửi yêu cầu: ${formatDate(state.deadline)}` : undefined}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Đóng</Button>
          <Button onClick={submit} loading={saving}>Gửi yêu cầu</Button>
        </>
      )}>
      <div className="space-y-4 text-sm">
        <select value={reasonType} onChange={(event) => { setReasonType(event.target.value); setError(''); }} aria-label="Lý do trả hàng" className={field}>
          <option value="">Chọn lý do *</option>
          {REASONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <ul className="divide-y divide-gray-100 border border-gray-100 rounded-2xl">
          {state.lines.map((line) => {
            const blocked = line.custom && reasonType === 'change_mind';
            return (
              <li key={line.invoiceDetailId} className="p-3 flex items-center gap-3">
                <div className="flex-1">
                  <p className="font-medium text-gray-900">{line.productName}</p>
                  <p className="text-xs text-gray-500">{line.option}{blocked && ' · áo in riêng chỉ trả khi lỗi do shop'}</p>
                </div>
                <label className="text-xs text-gray-500 flex items-center gap-1">
                  Trả
                  <input type="number" min="0" max={line.returnable} placeholder="0" disabled={blocked} value={qty[line.invoiceDetailId] || ''}
                    onChange={(event) => { setQty({ ...qty, [line.invoiceDetailId]: Math.min(line.returnable, Math.max(0, Math.floor(Number(event.target.value) || 0))) }); setError(''); }}
                    aria-label={`Số lượng trả ${line.productName}`} className="w-16 px-2 py-1.5 border border-gray-200 rounded-lg text-center" />
                  / {line.returnable}
                </label>
              </li>
            );
          })}
        </ul>
        <textarea value={reason} rows={2} maxLength={255} onChange={(event) => { setReason(event.target.value); setError(''); }}
          aria-label="Mô tả" placeholder="Mô tả tình trạng hàng *" className={field} />
        <label className="block">
          <span className="text-gray-700 font-medium">Ảnh chụp {shopFault ? '(bắt buộc, tối đa 5)' : '(không bắt buộc)'}</span>
          <input type="file" accept="image/*" multiple className="mt-1 block text-xs"
            onChange={(event) => { setPhotos(Array.from(event.target.files || []).slice(0, MAX_PHOTOS)); setError(''); }} />
        </label>
        <div className="space-y-2">
          <p className="text-gray-700 font-medium">Nhận tiền hoàn về</p>
          <label className="flex items-center gap-2"><input type="radio" name="requestRefund" checked={method === 'wallet'} onChange={() => setMethod('wallet')} /> Ví LoveTee</label>
          <label className={`flex items-center gap-2 ${accounts.length ? '' : 'opacity-50'}`}>
            <input type="radio" name="requestRefund" checked={method === 'bank_transfer'} disabled={!accounts.length} onChange={() => setMethod('bank_transfer')} /> Tài khoản ngân hàng đã xác minh
          </label>
          {!accounts.length && <Link to="/me/bank-accounts" className="text-primary-700 underline text-xs">Liên kết tài khoản ngân hàng</Link>}
          {method === 'bank_transfer' && (
            <select value={bankAccountId} onChange={(event) => { setBankAccountId(event.target.value); setError(''); }} aria-label="Tài khoản nhận tiền" className={field}>
              <option value="">Chọn tài khoản</option>
              {accounts.map((account) => <option key={account.bankAccountId} value={account.bankAccountId}>{account.bankName} · {account.accountNumberMasked || account.accountNumber}</option>)}
            </select>
          )}
        </div>
        <p className="text-xs text-gray-500">
          Lỗi do shop: shop chịu phí gửi hàng trả. Đổi ý: bạn tự trả phí gửi. Tiền được hoàn sau khi shop nhận và kiểm tra hàng.
          {' '}<Link to="/chinh-sach-doi-tra" className="text-primary-700 underline">Xem chính sách</Link>
        </p>
        <p className="flex justify-between border-t border-gray-100 pt-3 font-semibold">
          <span>Dự kiến hoàn</span><span className="text-primary-600">{formatCurrency(estimate)}</span>
        </p>
        {error && <p role="alert" className="text-red-600">{error}</p>}
      </div>
    </Modal>
  );
};

/** On a delivered order: the button to ask for a return, and the status of the latest request. */
const ReturnRequestSection = ({ invoiceId }) => {
  const confirm = useConfirm();
  const toast = useToast();
  const [state, setState] = useState(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(() => returnRequestApi.state(invoiceId, { silent: true }).then(setState).catch(() => setState(null)), [invoiceId]);
  useEffect(() => { load(); }, [load]);

  if (!state || (!state.eligible && !state.request)) return null;
  const request = state.request;

  const cancel = () => confirm({
    title: `Huỷ yêu cầu ${request.requestCode}?`,
    message: 'Bạn có thể gửi yêu cầu khác nếu còn trong hạn.',
    confirmText: 'Huỷ yêu cầu',
    onConfirm: async () => { await returnRequestApi.cancel(request.requestId); toast.success('Đã huỷ yêu cầu trả hàng'); load(); },
  });

  return (
    <section className="bg-white rounded-2xl border border-gray-100 p-5 space-y-2 text-sm">
      <h3 className="font-semibold text-gray-900">Trả hàng</h3>
      {request && (
        <div className="space-y-1">
          <p><span className="font-mono text-xs">{request.requestCode}</span> · <strong>{request.statusLabel}</strong></p>
          <p className="text-gray-500">{request.reasonTypeLabel}: {request.reason}</p>
          {request.lines.map((line) => <p key={line.invoiceDetailId} className="text-xs text-gray-500">{line.productName} × {line.quantity}</p>)}
          {request.rejectReason && <p className="text-red-600">Lý do từ chối: {request.rejectReason}</p>}
          {['pending', 'approved'].includes(request.status) && (
            <button type="button" onClick={cancel} className="text-xs text-red-600 underline">Huỷ yêu cầu</button>
          )}
        </div>
      )}
      {state.eligible && <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Yêu cầu trả hàng</Button>}
      {open && (
        <RequestForm invoiceId={invoiceId} state={state} onClose={() => setOpen(false)}
          onSent={() => { setOpen(false); toast.success('Đã gửi yêu cầu, shop sẽ phản hồi'); load(); }} />
      )}
    </section>
  );
};

export default ReturnRequestSection;
