import { useEffect, useState } from 'react';
import { Landmark, Wallet } from 'lucide-react';
import Modal from '../ui/Modal';
import { Button } from '../ui';
import useConfirm from '../../hooks/useConfirm';
import adminWalletApi from '../../services/adminWalletApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate } from '../../utils/formatDate';

/**
 * "Trả hàng" of a delivered online order (admin, when the goods are back): how many of each line, which are defective
 * (disposed, the others go back to stock), shipping fee when the shop was at fault, money to the wallet or the bank.
 * Mounted per opening; onDone() after the return is recorded.
 */
const OnlineReturnModal = ({ invoiceId, request = null, onClose, onDone }) => {
  const confirm = useConfirm();
  const [data, setData] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [qty, setQty] = useState(() => Object.fromEntries((request?.lines || []).map((line) => [line.invoiceDetailId, line.quantity])));
  const [defective, setDefective] = useState({});
  const [reason, setReason] = useState(request ? `${request.reasonTypeLabel}: ${request.reason}`.slice(0, 255) : '');
  const [shopFault, setShopFault] = useState(Boolean(request) && request.reasonType !== 'change_mind');
  const [refundShipping, setRefundShipping] = useState(false);
  const [method, setMethod] = useState(request?.refundMethod || 'wallet');
  const [bankAccountId, setBankAccountId] = useState(request?.bankAccountId ? String(request.bankAccountId) : '');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    adminWalletApi.returnable(invoiceId).then((result) => {
      if (!alive) return;
      setData(result);
      if (result.customerId) adminWalletApi.bankAccounts(result.customerId).then((list) => { if (alive) setAccounts(list || []); }).catch(() => {});
    }).catch((err) => { if (alive) setError(err.message || 'Không tải được đơn'); });
    return () => { alive = false; };
  }, [invoiceId]);

  const lines = data?.lines || [];
  const verified = accounts.filter((account) => account.status === 'verified');
  const picked = lines.filter((line) => Number(qty[line.invoiceDetailId]) > 0);
  const goods = picked.reduce((sum, line) => sum + Number(line.unitValue) * Number(qty[line.invoiceDetailId]), 0);
  const shipping = shopFault && refundShipping && !data?.shippingRefunded ? Number(data?.shippingFee || 0) : 0;
  const estimate = goods + shipping;

  const submit = async () => {
    if (!picked.length) return setError('Chọn ít nhất một món khách trả');
    if (!shopFault && picked.some((line) => line.custom)) return setError('Áo in riêng chỉ nhận trả khi lỗi do shop');
    if (!reason.trim()) return setError('Vui lòng ghi lý do trả hàng');
    if (method === 'bank_transfer' && !bankAccountId) return setError('Chọn tài khoản đã xác minh của khách');
    const account = verified.find((item) => String(item.bankAccountId) === String(bankAccountId));
    const ok = await confirm({
      title: `Nhận trả hàng đơn ${data.invoiceCode}?`,
      message: `Hoàn khoảng ${formatCurrency(estimate)} ${method === 'wallet' ? 'vào Ví LoveTee' : `về ${account.bankName} ${account.accountNumber}`}.`,
      details: [
        'Hàng lỗi bị huỷ khỏi kho, hàng còn lại được nhập lại kho.',
        method === 'bank_transfer' && !reference.trim() && 'Chưa có mã giao dịch: tạo phiếu chờ, chuyển khoản xong vào Ví & giao dịch → Hoàn tiền đơn hàng.',
        'Không hoàn tác được.',
      ].filter(Boolean),
      confirmText: 'Nhận hàng & hoàn tiền',
    });
    if (!ok) return;
    setSaving(true);
    setError('');
    try {
      await adminWalletApi.createOnlineReturn(invoiceId, {
        lines: picked.map((line) => ({ invoiceDetailId: line.invoiceDetailId, quantity: Number(qty[line.invoiceDetailId]), defective: Boolean(defective[line.invoiceDetailId]) })),
        reason: reason.trim(), refundMethod: method, shopFault, refundShipping: shopFault && refundShipping,
        refundBankAccountId: method === 'bank_transfer' ? Number(bankAccountId) : null,
        refundTransferReference: method === 'bank_transfer' && reference.trim() ? reference.trim() : null,
      });
      onDone();
    } catch (err) {
      setError(err.message || 'Không nhận trả được');
    } finally {
      setSaving(false);
    }
  };

  const destination = (value, Icon, title, disabled = false) => (
    <label className={`flex items-center gap-2 rounded-xl border p-3 text-sm ${disabled ? 'opacity-50' : 'cursor-pointer'} ${method === value ? 'border-primary-400 bg-primary-50/60' : 'border-gray-200'}`}>
      <input type="radio" name="returnRefund" className="accent-primary-600" checked={method === value} disabled={disabled}
        onChange={() => { setMethod(value); setError(''); }} />
      <Icon className="w-4 h-4 text-primary-600" /> <span className="font-semibold">{title}</span>
    </label>
  );

  return (
    <Modal open onClose={onClose} closeDisabled={saving} size="lg" title={`Trả hàng đơn ${data?.invoiceCode || ''}`}
      description={data ? [data.buyerName, `hạn trả ${data.deadline ? formatDate(data.deadline) : '—'}`].filter(Boolean).join(' · ') : 'Đang tải...'}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Đóng</Button>
          <Button onClick={submit} loading={saving} disabled={!data?.returnable}>Nhận hàng & hoàn tiền</Button>
        </>
      )}>
      {data && (
        <div className="space-y-4">
          {!data.returnable && <p role="alert" className="text-sm text-red-600">{data.reason}</p>}
          <ul className="divide-y divide-gray-100 border border-gray-100 rounded-2xl">
            {lines.map((line) => (
              <li key={line.invoiceDetailId} className="p-3 flex flex-wrap items-center gap-3 text-sm">
                <div className="flex-1 min-w-[12rem]">
                  <p className="font-medium text-gray-900">
                    {line.productName}
                    {line.custom && <span className="ml-1 text-xs text-amber-700">(in riêng)</span>}
                    {line.gift && <span className="ml-1 text-xs text-emerald-700">(quà tặng)</span>}
                  </p>
                  <p className="text-xs text-gray-500">{line.option} · đã giao {line.sold}{line.returned > 0 && ` · đã trả ${line.returned}`} · {formatCurrency(line.unitValue)}/món</p>
                </div>
                <label className="text-xs text-gray-500 flex items-center gap-1">
                  Trả
                  <input type="number" min="0" max={line.returnable} value={qty[line.invoiceDetailId] || ''} placeholder="0"
                    disabled={!data.returnable || line.returnable === 0}
                    onChange={(event) => { setQty({ ...qty, [line.invoiceDetailId]: Math.min(line.returnable, Math.max(0, Math.floor(Number(event.target.value) || 0))) }); setError(''); }}
                    aria-label={`Số lượng trả ${line.productName}`} className="w-16 px-2 py-1.5 border border-gray-200 rounded-lg text-sm text-center" />
                  / {line.returnable}
                </label>
                <label className="text-xs text-gray-600 flex items-center gap-1.5">
                  <input type="checkbox" className="accent-primary-600" checked={Boolean(defective[line.invoiceDetailId])}
                    disabled={!Number(qty[line.invoiceDetailId])}
                    onChange={(event) => setDefective({ ...defective, [line.invoiceDetailId]: event.target.checked })} />
                  Hàng lỗi
                </label>
              </li>
            ))}
          </ul>
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-primary-600" checked={shopFault}
                onChange={(event) => { setShopFault(event.target.checked); if (!event.target.checked) setRefundShipping(false); setError(''); }} />
              Lỗi do shop (sai hàng, hàng lỗi, in sai mẫu)
            </label>
            <label className={`flex items-center gap-2 text-sm ${!shopFault || data.shippingRefunded ? 'opacity-50' : ''}`}>
              <input type="checkbox" className="accent-primary-600" checked={refundShipping} disabled={!shopFault || data.shippingRefunded}
                onChange={(event) => setRefundShipping(event.target.checked)} />
              Hoàn cả phí ship {formatCurrency(data.shippingFee)}{data.shippingRefunded && ' (đã hoàn)'}
            </label>
          </div>
          <textarea value={reason} onChange={(event) => { setReason(event.target.value); setError(''); }} rows={2} maxLength={255}
            aria-label="Lý do trả hàng" placeholder="Lý do trả hàng *" className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm" />
          <div className="grid sm:grid-cols-2 gap-2">
            {destination('wallet', Wallet, 'Ví LoveTee')}
            {destination('bank_transfer', Landmark, 'Tài khoản ngân hàng', verified.length === 0)}
          </div>
          {verified.length === 0 && <p className="text-xs text-gray-500">Khách chưa có tài khoản ngân hàng đã xác minh.</p>}
          {method === 'bank_transfer' && (
            <div className="grid sm:grid-cols-2 gap-2">
              <select value={bankAccountId} onChange={(event) => { setBankAccountId(event.target.value); setError(''); }}
                aria-label="Tài khoản nhận tiền" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
                <option value="">Chọn tài khoản</option>
                {verified.map((account) => <option key={account.bankAccountId} value={account.bankAccountId}>{account.bankName} · {account.accountNumber}</option>)}
              </select>
              <input value={reference} onChange={(event) => setReference(event.target.value)} maxLength={100} aria-label="Mã giao dịch"
                placeholder="Mã GD (nếu đã chuyển)" className="px-3 py-2 border border-gray-200 rounded-xl text-sm" />
            </div>
          )}
          {data.returns.length > 0 && (
            <div className="text-xs text-gray-500 space-y-0.5">
              <p className="font-semibold text-gray-700">Đã trả trước đó</p>
              {data.returns.map((item) => <p key={item.returnId}>{item.returnCode} · {formatCurrency(item.returnedValue)} · {item.reason}</p>)}
            </div>
          )}
          <p className="flex justify-between border-t border-gray-100 pt-3 text-base font-semibold">
            <span>Hoàn cho khách (ước tính)</span><span className="text-primary-600">{formatCurrency(estimate)}</span>
          </p>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </Modal>
  );
};

export default OnlineReturnModal;
