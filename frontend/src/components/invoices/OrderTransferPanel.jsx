import { useEffect, useState } from 'react';
import { Clock, Copy, FlaskConical, Loader2 } from 'lucide-react';
import { Button } from '../ui';
import formatCurrency from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import { copyText } from '../../utils/shareText';

/** "h:mm:ss" / "mm:ss" left until the deadline, null once it has passed. */
const timeLeft = (deadline, now) => {
  const seconds = Math.floor((new Date(deadline).getTime() - now) / 1000);
  if (seconds <= 0) return null;
  const h = Math.floor(seconds / 3600);
  const mm = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

const CopyRow = ({ label, value, display, mono = false, strong = false }) => (
  <div className="flex items-center gap-3 py-3">
    <div className="min-w-0 flex-1">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-gray-900 break-all ${mono ? 'font-mono tracking-wide' : ''} ${strong ? 'text-lg font-bold' : 'font-semibold'}`}>{display ?? value}</p>
    </div>
    <Button size="sm" variant="outline" icon={Copy} onClick={() => copyText(String(value), `Đã sao chép ${label.toLowerCase()}`)}
      aria-label={`Sao chép ${label.toLowerCase()}`}>Sao chép</Button>
  </div>
);

/**
 * Bank transfer of an online order awaiting payment: SePay QR, shop account, exact amount and transfer text (the
 * invoice code). The order page polls the server; SePay's webhook marks the order paid as soon as the money arrives.
 * transfer = invoice.transfer (null when the shop has not set its receiving account).
 */
const OrderTransferPanel = ({ transfer, expiresAt, onSimulate, className = '' }) => {
  const [now, setNow] = useState(() => Date.now());
  const [qrFailed, setQrFailed] = useState(false);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const left = expiresAt ? timeLeft(expiresAt, now) : null;

  return (
    <section className={`bg-white rounded-3xl border border-primary-100 p-6 ${className}`} aria-label="Thanh toán chuyển khoản">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-primary-50 border border-primary-100 p-4 mb-5" role="status" aria-live="polite">
        <Loader2 className="w-5 h-5 text-primary-600 shrink-0 motion-safe:animate-spin" />
        <p className="flex-1 min-w-[200px] text-sm text-gray-800">
          Đang chờ bạn chuyển khoản… Tiền về là đơn tự xác nhận đã thanh toán, trang tự cập nhật.
          {expiresAt && <> Hàng được giữ đến <strong>{formatDateTime(expiresAt, { seconds: false })}</strong>, quá giờ đơn sẽ tự huỷ.</>}
        </p>
        {left && <span className="inline-flex items-center gap-1 font-mono font-semibold text-primary-700"><Clock className="w-4 h-4" />{left}</span>}
      </div>

      {transfer ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6 items-start">
            <div className="text-center">
              {transfer.qrImageUrl && !qrFailed ? (
                <img src={transfer.qrImageUrl} alt={`Mã QR chuyển ${formatCurrency(transfer.amount)} nội dung ${transfer.content}`}
                  onError={() => setQrFailed(true)} className="w-[240px] h-auto mx-auto rounded-xl border border-gray-200 bg-white" />
              ) : (
                <div className="w-[240px] h-[240px] mx-auto rounded-xl border border-dashed border-gray-300 flex items-center justify-center text-xs text-gray-500 p-4">
                  Không tải được mã QR, hãy chuyển khoản theo thông tin bên cạnh.
                </div>
              )}
              <p className="mt-2 text-xs text-gray-500">Mở app ngân hàng bất kỳ và quét mã</p>
            </div>
            <div className="divide-y divide-gray-100">
              <div className="pb-3">
                <p className="text-xs text-gray-500">Ngân hàng</p>
                <p className="font-semibold text-gray-900">{transfer.bankName}</p>
              </div>
              <CopyRow label="Số tài khoản" value={transfer.accountNumber} mono />
              <div className="py-3">
                <p className="text-xs text-gray-500">Chủ tài khoản</p>
                <p className="font-semibold text-gray-900">{transfer.accountHolder}</p>
              </div>
              <CopyRow label="Số tiền" value={Number(transfer.amount)} display={formatCurrency(transfer.amount)} strong />
              <CopyRow label="Nội dung chuyển khoản" value={transfer.content} mono strong />
            </div>
          </div>
          <p className="mt-4 text-sm text-gray-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
            Chuyển <strong>đúng số tiền</strong> và giữ <strong>đúng nội dung {transfer.content}</strong>. Sai số tiền hoặc thiếu nội dung
            thì đơn chưa được xác nhận tự động, cửa hàng sẽ kiểm tra và liên hệ bạn.
          </p>
          {transfer.canSimulate && onSimulate && (
            <Button className="mt-4" icon={FlaskConical} variant="secondary" onClick={onSimulate}>Giả lập đã chuyển khoản (demo)</Button>
          )}
        </>
      ) : (
        <p className="text-sm text-gray-700">Cửa hàng chưa mở thanh toán chuyển khoản tự động. Vui lòng liên hệ cửa hàng để được hướng dẫn.</p>
      )}
    </section>
  );
};

export default OrderTransferPanel;
