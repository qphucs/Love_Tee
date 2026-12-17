import { useState } from 'react';
import { CheckCircle2, Copy } from 'lucide-react';
import { Button, Input } from '../ui';
import adminWalletApi from '../../services/adminWalletApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import { copyText } from '../../utils/shareText';

const CopyRow = ({ label, value, display, mono = false, strong = false }) => (
  <div className="flex items-center gap-3 py-2.5">
    <div className="min-w-0 flex-1">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-gray-900 break-all ${mono ? 'font-mono tracking-wide' : ''} ${strong ? 'text-lg font-bold text-primary-700' : 'font-semibold'}`}>
        {display ?? value}
      </p>
    </div>
    <Button size="sm" variant="outline" icon={Copy} onClick={() => copyText(String(value), `Đã sao chép ${label.toLowerCase()}`)}
      aria-label={`Sao chép ${label.toLowerCase()}`}>Sao chép</Button>
  </div>
);

/**
 * A bank refund slip as the admin transfers it by hand: the customer's verified account, amount, suggested transfer
 * text and a VietQR, then the bank's transaction code to close the slip (a code is accepted once only).
 * refund = AdminRefundView; onCompleted(updated) after the slip is closed.
 */
const RefundTransferPanel = ({ refund, onCompleted }) => {
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);

  if (refund.method !== 'bank_transfer') {
    return <p className="text-sm text-gray-600">Hoàn vào Ví LoveTee: tiền đã cộng ngay cho khách, không cần chuyển khoản.</p>;
  }

  const submit = async (event) => {
    event.preventDefault();
    const code = reference.trim();
    if (!code) {
      setError('Vui lòng nhập mã giao dịch ngân hàng');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const updated = await adminWalletApi.completeRefund(refund.refundId, code);
      onCompleted?.(updated);
    } catch (err) {
      setError(err.message || 'Không xác nhận được, thử lại');
    } finally {
      setSaving(false);
    }
  };

  const pending = refund.status === 'pending';
  return (
    <section className="space-y-4" aria-label="Thông tin chuyển khoản hoàn tiền">
      <div className={`grid gap-5 items-start ${pending && refund.qrImageUrl && !qrFailed ? 'md:grid-cols-[200px_1fr]' : ''}`}>
        {pending && refund.qrImageUrl && !qrFailed && (
          <div className="text-center">
            <img src={refund.qrImageUrl} alt={`Mã QR chuyển ${formatCurrency(refund.amount)} cho ${refund.accountHolder}`}
              onError={() => setQrFailed(true)} className="w-full max-w-[200px] mx-auto rounded-xl border border-gray-100 bg-white" />
            <p className="text-xs text-gray-500 mt-2">Quét bằng app ngân hàng của shop: đã điền sẵn số tiền và nội dung.</p>
          </div>
        )}
        <div className="divide-y divide-gray-100">
          <CopyRow label="Ngân hàng" value={refund.bankName} />
          <CopyRow label="Số tài khoản" value={refund.accountNumber} mono />
          <CopyRow label="Chủ tài khoản" value={refund.accountHolder} />
          <CopyRow label="Số tiền" value={Math.round(Number(refund.amount))} display={formatCurrency(refund.amount)} strong />
          {refund.transferContent && <CopyRow label="Nội dung chuyển khoản" value={refund.transferContent} mono />}
        </div>
      </div>

      {pending ? (
        <form onSubmit={submit} className="rounded-2xl bg-amber-50 border border-amber-100 p-4 space-y-3">
          <p className="text-sm text-amber-900">Chuyển xong thì nhập mã giao dịch trên sao kê. Khách nhận thông báo ngay.</p>
          <Input label="Mã giao dịch ngân hàng" value={reference} onChange={(event) => { setReference(event.target.value); setError(''); }}
            placeholder="VD: FT24351xxxx" maxLength={100} error={error} autoComplete="off" />
          <Button type="submit" loading={saving} icon={CheckCircle2}>Xác nhận đã chuyển</Button>
        </form>
      ) : (
        <p className="rounded-2xl bg-emerald-50 border border-emerald-100 p-4 text-sm text-emerald-800">
          Đã hoàn lúc {formatDateTime(refund.completedAt)} · mã giao dịch <strong className="font-mono">{refund.transferReference}</strong>
          {refund.processedBy ? ` · ${refund.processedBy}` : ''}
        </p>
      )}
    </section>
  );
};

export default RefundTransferPanel;
