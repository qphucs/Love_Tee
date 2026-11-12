import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock, Copy, FlaskConical, Loader2, XCircle } from 'lucide-react';
import { Button, Card, Skeleton } from '../../components/ui';
import ErrorState from '../../components/shared/ErrorState';
import { TopupBadge } from '../../components/wallet/walletUi';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import formatCurrency from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import { copyText } from '../../utils/shareText';
import { walletApi } from '../../services/walletApi';

const POLL_MS = 5000;

/** "mm:ss" left until the deadline, null once it has passed. */
const timeLeft = (deadline, now) => {
  const seconds = Math.floor((new Date(deadline).getTime() - now) / 1000);
  if (seconds <= 0) return null;
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};

const CopyRow = ({ label, value, display, mono = false, strong = false }) => (
  <div className="flex items-center gap-3 py-3">
    <div className="min-w-0 flex-1">
      <p className="text-xs text-warm-500">{label}</p>
      <p className={`text-warm-900 break-all ${mono ? 'font-mono tracking-wide' : ''} ${strong ? 'text-lg font-bold' : 'font-semibold'}`}>{display ?? value}</p>
    </div>
    <Button size="sm" variant="outline" icon={Copy} onClick={() => copyText(String(value), `Đã sao chép ${label.toLowerCase()}`)}
      aria-label={`Sao chép ${label.toLowerCase()}`}>Sao chép</Button>
  </div>
);

/**
 * /me/wallet/topups/:id — where to transfer (bank, account, holder, exact amount, transfer text = code, QR), the
 * countdown of the 30 minutes, and the result: the page asks the server every 5 seconds until the money is credited.
 */
const TopupDetailPage = () => {
  const { topupId } = useParams();
  const reduceMotion = useReducedMotion();
  const confirm = useConfirm();
  const toast = useToast();
  const [topup, setTopup] = useState(null);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [qrFailed, setQrFailed] = useState(false);
  const previousStatus = useRef(null);

  const load = useCallback((silent = false) => walletApi.topup(topupId, { silent })
    .then((found) => {
      if (previousStatus.current === 'pending' && found.status === 'completed') {
        toast.success(`Đã cộng ${formatCurrency(found.amount)} vào Ví LoveTee`);
      }
      previousStatus.current = found.status;
      setTopup(found);
    })
    .catch((failure) => { if (!silent) setError(failure); }), [topupId, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const waiting = topup?.status === 'pending';
  useEffect(() => {
    if (!waiting) return undefined;
    const poll = setInterval(() => load(true), POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [waiting, load]);

  if (error) return <ErrorState title="Không tìm thấy lệnh nạp" message={error.message} />;
  if (!topup) return <Card padding="md"><Skeleton height="320px" /></Card>;

  const left = waiting ? timeLeft(topup.expiresAt, now) : null;
  const instruction = topup.instruction;

  const cancel = () => confirm({
    title: `Huỷ lệnh nạp ${topup.topupCode}?`,
    message: 'Nếu bạn đã chuyển khoản, đừng huỷ: tiền về sau vẫn được cộng vào ví.',
    confirmText: 'Huỷ lệnh nạp',
    tone: 'danger',
    onConfirm: async () => {
      setTopup(await walletApi.cancelTopup(topup.topupId));
      toast.success('Đã huỷ lệnh nạp');
    },
  });

  const simulate = () => confirm({
    title: 'Giả lập đã chuyển khoản?',
    message: `Chế độ demo: hệ thống gửi một giao dịch ${formatCurrency(topup.amount)} với nội dung ${topup.topupCode} qua đúng luồng webhook của cổng thanh toán.`,
    confirmText: 'Giả lập chuyển khoản',
    onConfirm: async () => {
      const result = await walletApi.simulatePaid(topup.topupId);
      previousStatus.current = result.status;
      setTopup(result);
      if (result.status === 'completed') toast.success(`Đã cộng ${formatCurrency(result.amount)} vào Ví LoveTee`);
    },
  });

  return (
    <div className="space-y-5 max-w-2xl">
      <Link to="/me/wallet" className="inline-flex items-center gap-1 text-sm text-warm-600 hover:text-primary-600">
        <ArrowLeft className="w-4 h-4" /> Ví LoveTee
      </Link>
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-bold text-warm-900">Lệnh nạp <span className="font-mono">{topup.topupCode}</span></h2>
        <TopupBadge topup={topup} />
      </header>

      <AnimatePresence mode="wait">
        {topup.status === 'completed' ? (
          <motion.div key="done" initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
            className="rounded-3xl bg-success-50 border border-success-200 p-8 text-center">
            <CheckCircle2 className="w-14 h-14 text-success-600 mx-auto" />
            <p className="mt-3 text-2xl font-bold text-warm-900">Đã cộng {formatCurrency(topup.amount)} vào ví</p>
            <p className="mt-1 text-sm text-warm-600">
              Lúc {formatDateTime(topup.completedAt, { seconds: false })}{topup.latePayment ? ' · tiền về sau hạn 30 phút nhưng vẫn được cộng' : ''}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link to="/products"><Button size="lg">Mua sắm ngay</Button></Link>
              <Link to="/me/wallet"><Button size="lg" variant="outline">Về ví</Button></Link>
            </div>
          </motion.div>
        ) : topup.status === 'mismatch' ? (
          <motion.div key="mismatch" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }}
            className="rounded-2xl bg-amber-50 border border-amber-200 p-5 flex gap-3">
            <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0" />
            <div className="text-sm text-amber-900">
              <p className="font-semibold">Số tiền nhận được ({formatCurrency(topup.receivedAmount)}) khác lệnh nạp ({formatCurrency(topup.amount)})</p>
              <p className="mt-1">Ví chưa được cộng. Shop sẽ kiểm tra và liên hệ bạn để xử lý; bạn không cần chuyển thêm.</p>
            </div>
          </motion.div>
        ) : !waiting ? (
          <motion.div key="closed" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }}
            className="rounded-2xl bg-warm-50 border border-warm-200 p-5 flex gap-3">
            <XCircle className="w-6 h-6 text-warm-500 shrink-0" />
            <div className="text-sm text-warm-700">
              <p className="font-semibold">{topup.status === 'expired' ? 'Lệnh nạp đã hết hạn' : 'Lệnh nạp đã huỷ'}</p>
              <p className="mt-1">Nếu bạn đã chuyển khoản đúng nội dung, tiền vẫn được cộng vào ví khi về tới shop.</p>
              <Link to="/me/wallet/topup" className="inline-block mt-3"><Button size="sm">Tạo lệnh nạp mới</Button></Link>
            </div>
          </motion.div>
        ) : (
          <motion.div key="pay" initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            <div className="flex items-center gap-3 rounded-2xl bg-primary-50 border border-primary-100 p-4" role="status" aria-live="polite">
              <Loader2 className={`w-5 h-5 text-primary-600 shrink-0 ${reduceMotion ? '' : 'animate-spin'}`} />
              <p className="flex-1 text-sm text-warm-800">Đang chờ tiền về… trang tự cập nhật, bạn không cần tải lại.</p>
              {left && <span className="inline-flex items-center gap-1 font-mono font-semibold text-primary-700"><Clock className="w-4 h-4" />{left}</span>}
            </div>

            {instruction ? (
              <Card padding="md">
                <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6 items-start">
                  <div className="text-center">
                    {(() => {
                      const transferContent = instruction.content || instruction.transferContent || topup.topupCode;
                      const primaryQr = instruction.qrImageUrl || instruction.qrUrl;
                      const fallbackQr = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(`2|99|${instruction.accountNumber}|${instruction.accountHolder}|${instruction.amount}|${transferContent}`)}`;
                      const qrSrc = !qrFailed && primaryQr ? primaryQr : fallbackQr;

                      return (
                        <div className="relative group">
                          <img
                            src={qrSrc}
                            alt={`Mã QR chuyển ${formatCurrency(instruction.amount)} nội dung ${transferContent}`}
                            onError={() => {
                              if (!qrFailed) setQrFailed(true);
                            }}
                            className="w-[220px] h-[220px] mx-auto rounded-xl border border-warm-200 bg-white object-contain p-2 shadow-sm"
                          />
                          <p className="mt-2 text-xs font-medium text-warm-600">Quét bằng app ngân hàng bất kỳ</p>
                        </div>
                      );
                    })()}
                  </div>
                  <div className="divide-y divide-warm-100">
                    <div className="pb-3">
                      <p className="text-xs text-warm-500">Ngân hàng</p>
                      <p className="font-semibold text-warm-900">{instruction.bankName}</p>
                    </div>
                    <CopyRow label="Số tài khoản" value={instruction.accountNumber} mono />
                    <div className="py-3">
                      <p className="text-xs text-warm-500">Chủ tài khoản</p>
                      <p className="font-semibold text-warm-900">{instruction.accountHolder}</p>
                    </div>
                    <CopyRow label="Số tiền" value={Number(instruction.amount)} display={formatCurrency(instruction.amount)} strong />
                    <CopyRow
                      label="Nội dung chuyển khoản"
                      value={instruction.content || instruction.transferContent || topup.topupCode}
                      display={instruction.content || instruction.transferContent || topup.topupCode}
                      mono
                      strong
                    />
                  </div>
                </div>
                <p className="mt-4 text-sm text-warm-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  Nhập <strong>đúng số tiền</strong> và <strong>đúng nội dung {instruction.content || instruction.transferContent || topup.topupCode}</strong>. Sai số tiền thì ví chưa được cộng
                  cho tới khi shop kiểm tra.
                </p>
              </Card>
            ) : (
              <Card padding="md"><p className="text-sm text-warm-700">Shop đang tạm đóng nạp tiền. Lệnh của bạn vẫn được giữ tới khi hết hạn.</p></Card>
            )}

            <div className="flex flex-wrap gap-3">
              {topup.canSimulate && (
                <Button icon={FlaskConical} variant="secondary" onClick={simulate}>Giả lập đã chuyển khoản (demo)</Button>
              )}
              <Button variant="ghost" className="text-danger-600 hover:bg-danger-50" onClick={cancel}>Huỷ lệnh nạp</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <p className="text-xs text-warm-500">Tạo lúc {formatDateTime(topup.createdAt, { seconds: false })} · hạn {formatDateTime(topup.expiresAt, { seconds: false })}</p>
    </div>
  );
};

export default TopupDetailPage;
