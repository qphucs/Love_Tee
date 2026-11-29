import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Award, CheckCircle2, Landmark, Loader2, RotateCcw, Undo2, Wallet } from 'lucide-react';
import invoiceApi from '../services/invoiceApi';
import { bankAccountApi } from '../services/walletApi';
import useAuth from '../hooks/useAuth';
import useConfirm from '../hooks/useConfirm';
import useToast from '../hooks/useToast';
import useReorder from '../hooks/useReorder';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import EmptyState from '../components/shared/EmptyState';
import MoneyText from '../components/shared/MoneyText';
import InvoiceTimeline from '../components/shared/InvoiceTimeline';
import PaymentQR from '../components/shared/PaymentQR';
import ShipmentTracker from '../components/invoices/ShipmentTracker';
import Modal from '../components/ui/Modal';
import { QuantityStepper } from '../components/ui/NumberInput';
import { INVOICE_STATUS, PAYMENT_STATUS } from '../utils/invoiceStatus';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDateTime } from '../utils/formatDate';
import { CUSTOMER_CANCEL_REASONS } from '../utils/cancelReasons';
import {
  ONLINE_RETURN_REASONS,
  computeOnlineRemainingToPay,
  computeReturnSummary,
  validateOnlineReturnRequest,
} from '../utils/returns';
import { calculateOrderPoints } from '../utils/loyaltyPoints';

const PAYMENT_METHOD = { cod: 'Khi nhận hàng (COD)', bank_transfer: 'Chuyển khoản', cash: 'Tiền mặt tại quầy', card_pos: 'Quẹt thẻ', vnpay: 'VNPay', momo: 'MoMo' };

const RETURN_REQ_BADGE = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-700',
  cancelled: 'bg-gray-100 text-gray-600',
};

/** /me/orders/:invoiceId — one order of the signed-in customer (inside "Tài khoản của tôi"). */
const InvoiceDetail = () => {
  const { invoiceId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [simulatingQr, setSimulatingQr] = useState(false);

  const [returnOpen, setReturnOpen] = useState(false);
  const [returnQty, setReturnQty] = useState({});
  const [returnReason, setReturnReason] = useState('');
  const [refundMethod, setRefundMethod] = useState('wallet');
  const [bankAccounts, setBankAccounts] = useState([]);
  const [bankAccountId, setBankAccountId] = useState('');
  const [returnError, setReturnError] = useState('');
  const [returnBusy, setReturnBusy] = useState(false);

  const { refreshUser } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const reorder = useReorder();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setInvoice(await invoiceApi.getInvoice(invoiceId));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => {
    load();
  }, [load]);

  const remainingQr = computeOnlineRemainingToPay(invoice);
  useEffect(() => {
    if (!invoice?.invoiceId || remainingQr <= 0) return undefined;
    const timer = setInterval(() => {
      invoiceApi.getInvoice(invoice.invoiceId)
        .then((latest) => { if (latest) setInvoice(latest); })
        .catch(() => {});
    }, 2500);
    return () => clearInterval(timer);
  }, [invoice?.invoiceId, remainingQr]);

  const openReturnModal = useCallback(() => {
    setReturnQty({});
    setReturnReason('');
    setRefundMethod('wallet');
    setReturnError('');
    setReturnOpen(true);
    bankAccountApi.list()
      .then((list) => {
        const verified = (list || []).filter((acc) => acc.status === 'verified');
        setBankAccounts(verified);
        const def = verified.find((acc) => acc.isDefault) || verified[0];
        if (def) setBankAccountId(String(def.bankAccountId));
      })
      .catch(() => setBankAccounts([]));
  }, []);

  useEffect(() => {
    if (invoice?.canRequestReturn && searchParams.get('return') === '1') {
      openReturnModal();
      const next = new URLSearchParams(searchParams);
      next.delete('return');
      setSearchParams(next, { replace: true });
    }
  }, [invoice?.canRequestReturn, searchParams, setSearchParams, openReturnModal]);

  const simulateQrPaid = async () => {
    if (!invoice?.invoiceId) return;
    setSimulatingQr(true);
    try {
      const updated = await invoiceApi.simulatePayment(invoice.invoiceId);
      setInvoice(updated);
      refreshUser().catch(() => {});
      toast.success(`Đã xác nhận thanh toán QR cho đơn ${updated.invoiceCode}`);
    } catch (err) {
      toast.error(err.message || 'Không giả lập được thanh toán QR');
    } finally {
      setSimulatingQr(false);
    }
  };

  const cancel = async () => {
    let cancelled = null;
    const ok = await confirm({
      title: `Huỷ đơn hàng ${invoice.invoiceCode}?`,
      message: 'Đơn đã huỷ không khôi phục được. Voucher còn hạn sẽ được trả lại.',
      input: { label: 'Lý do huỷ', required: true, choices: CUSTOMER_CANCEL_REASONS, otherLabel: 'Lý do khác',
        chooseMessage: 'Vui lòng chọn lý do huỷ đơn', requiredMessage: 'Vui lòng nhập lý do huỷ đơn' },
      confirmText: 'Huỷ đơn',
      cancelText: 'Không huỷ',
      tone: 'danger',
      onConfirm: async (reason) => { cancelled = await invoiceApi.cancelInvoice(invoiceId, reason); },
    });
    if (!ok) return;
    if (cancelled) setInvoice(cancelled);
    toast.success(`Đã huỷ đơn hàng ${invoice.invoiceCode}`);
  };

  const returnableLines = useMemo(() => invoice?.returnableLines || [], [invoice]);
  const selectedReturnLines = useMemo(
    () => returnableLines
      .filter((line) => (returnQty[line.invoiceDetailId] || 0) > 0)
      .map((line) => ({ invoiceDetailId: line.invoiceDetailId, quantity: returnQty[line.invoiceDetailId] })),
    [returnableLines, returnQty],
  );
  const returnSummary = useMemo(
    () => computeReturnSummary({ lines: returnableLines, quantities: returnQty, mode: 'refund' }),
    [returnableLines, returnQty],
  );

  const submitReturn = async () => {
    const check = validateOnlineReturnRequest({
      selectedLines: selectedReturnLines,
      reason: returnReason,
      refundMethod,
      bankAccountId: refundMethod === 'bank_transfer' ? bankAccountId : null,
    });
    if (!check.valid) {
      setReturnError(check.error);
      return;
    }
    setReturnBusy(true);
    setReturnError('');
    try {
      const updated = await invoiceApi.requestReturn(invoice.invoiceId, {
        items: selectedReturnLines,
        reason: returnReason.trim(),
        refundMethod,
        bankAccountId: refundMethod === 'bank_transfer' ? Number(bankAccountId) : null,
      });
      setInvoice(updated);
      setReturnOpen(false);
      toast.success('Đã gửi yêu cầu trả hàng cho cửa hàng');
    } catch (err) {
      setReturnError(err.message || 'Không gửi được yêu cầu trả hàng');
    } finally {
      setReturnBusy(false);
    }
  };

  const cancelReturnReq = async (req) => {
    let updated = null;
    const ok = await confirm({
      title: `Huỷ yêu cầu trả hàng ${req.requestCode}?`,
      message: 'Sau khi huỷ, bạn vẫn có thể gửi lại yêu cầu mới nếu còn trong thời hạn 7 ngày.',
      confirmText: 'Huỷ yêu cầu',
      cancelText: 'Giữ lại',
      tone: 'danger',
      onConfirm: async () => {
        updated = await invoiceApi.cancelReturnRequest(invoice.invoiceId, req.requestId);
      },
    });
    if (!ok) return;
    if (updated) setInvoice(updated);
    toast.success(`Đã huỷ yêu cầu ${req.requestCode}`);
  };

  if (loading) return <Loading text="Đang tải đơn hàng..." />;
  if (error) {
    return (
      <div>
        {error.status === 404
          ? <EmptyState title="Không tìm thấy đơn hàng" description="Đơn hàng không tồn tại hoặc không thuộc tài khoản của bạn." actionText="Đơn mua" actionLink="/me/orders" />
          : <ErrorState title="Không tải được đơn hàng" message={error.message} onRetry={load} />}
      </div>
    );
  }

  const status = INVOICE_STATUS[invoice.invoiceStatus] || { label: invoice.invoiceStatus, badge: 'bg-gray-100 text-gray-600' };
  const cancellable = ['pending', 'confirmed'].includes(invoice.invoiceStatus);
  const qrPaidBanner = remainingQr === 0 && ['bank_transfer', 'vnpay'].includes(invoice.paymentMethod) && invoice.paymentStatus === 'paid';
  const hasReturnSection = (invoice.returnRequests?.length || 0) > 0 || (invoice.returns?.length || 0) > 0;

  return (
    <div>
      <Link to="/me/orders" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-primary-600 mb-4">
        <ArrowLeft className="w-4 h-4" /> Đơn mua
      </Link>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold font-mono text-warm-900">{invoice.invoiceCode}</h2>
            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${status.badge}`}>{status.label}</span>
          </div>
          <p className="text-sm text-gray-500 mt-1">Đặt lúc {formatDateTime(invoice.createdAt)} · {PAYMENT_STATUS[invoice.paymentStatus] || invoice.paymentStatus}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {cancellable && invoice.invoiceChannel !== 'pos' && (
            <button type="button" onClick={cancel} className="px-4 py-2.5 rounded-xl border border-red-200 text-red-600 text-sm font-semibold bg-white hover:bg-red-50">
              Hủy đơn hàng
            </button>
          )}
          {invoice.canRequestReturn && (
            <button type="button" onClick={openReturnModal}
              className="px-4 py-2.5 rounded-xl border border-primary-200 text-primary-700 text-sm font-semibold bg-primary-50/70 hover:bg-primary-100 inline-flex items-center gap-1.5">
              <Undo2 className="w-4 h-4" /> Yêu cầu trả hàng / hoàn tiền
            </button>
          )}
          {invoice.items.some((item) => !item.customRequestId) && (
            <button type="button" onClick={() => reorder(invoice)}
              className="px-4 py-2.5 rounded-xl border border-warm-200 text-warm-800 text-sm font-semibold bg-white hover:bg-warm-50 inline-flex items-center gap-1.5">
              <RotateCcw className="w-4 h-4" /> Mua lại
            </button>
          )}
        </div>
      </div>

      {invoice.awaitingTransfer && invoice.invoiceStatus === 'pending' && remainingQr > 0 && (
        <p className="mb-4 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
          Cửa hàng đang chờ khoản chuyển khoản của bạn ({formatCurrency(remainingQr)}).
          {invoice.paymentExpiresAt
            ? ` Hàng được giữ đến ${formatDateTime(invoice.paymentExpiresAt)}, quá giờ này đơn sẽ tự hủy.`
            : ''}
        </p>
      )}

      {remainingQr > 0 && (
        <div className="mb-6 space-y-3">
          <PaymentQR
            amount={remainingQr}
            content={invoice.invoiceCode}
            title={`Quét VietQR thanh toán đơn ${invoice.invoiceCode}`}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span className="inline-flex items-center gap-2 font-medium">
              <Loader2 className="w-4 h-4 animate-spin text-amber-700" />
              Đang chờ hệ thống xác nhận chuyển khoản...
            </span>
            <button
              type="button"
              onClick={simulateQrPaid}
              disabled={simulatingQr}
              className="px-3.5 py-1.5 rounded-xl border border-dashed border-amber-500 bg-white text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer disabled:opacity-50"
            >
              {simulatingQr ? 'Đang xác nhận...' : 'Giả lập đã chuyển khoản (demo)'}
            </button>
          </div>
        </div>
      )}

      {qrPaidBanner && (
        <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2 font-semibold">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          Đã nhận thanh toán chuyển khoản VietQR cho đơn hàng này.
        </div>
      )}

      {/* Shipment tracking step-progress bar */}
      <ShipmentTracker invoice={invoice} className="mb-6" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <section className="bg-white rounded-3xl border border-gray-100 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Sản phẩm</h2>
            <ul className="divide-y divide-gray-100">
              {invoice.items.map((item) => (
                <li key={item.invoiceDetailId} className="py-3 flex justify-between gap-4 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900">{item.productName}</p>
                    {item.option && <p className="text-xs text-gray-500 break-words">{item.option}</p>}
                    <p className="text-xs text-gray-400">SKU {item.sku} · SL {item.quantity}</p>
                  </div>
                  <MoneyText value={item.lineTotal} className="font-semibold text-gray-900 shrink-0" />
                </li>
              ))}
            </ul>
          </section>

          {hasReturnSection && (
            <section className="bg-white rounded-3xl border border-gray-100 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-gray-900">Đổi / trả &amp; hoàn tiền</h2>
                {invoice.returnDeadline && (
                  <span className="text-xs text-gray-400">Hạn trả hàng: {formatDateTime(invoice.returnDeadline, { seconds: false })}</span>
                )}
              </div>

              {(invoice.returnRequests || []).map((req) => (
                <div key={req.requestId} className="rounded-2xl border border-gray-100 bg-gray-50/70 p-4 space-y-2 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-gray-900">{req.requestCode}</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${RETURN_REQ_BADGE[req.status] || 'bg-gray-100 text-gray-700'}`}>
                        {req.statusLabel || req.status}
                      </span>
                    </div>
                    <span className="font-semibold text-primary-600">{formatCurrency(req.requestedValue)}</span>
                  </div>
                  <p className="text-xs text-gray-600">Lý do: <strong>{req.reason}</strong></p>
                  <p className="text-xs text-gray-500">
                    Hoàn về: {req.refundMethod === 'bank_transfer' ? `Chuyển khoản (${req.bankAccountSummary || 'Ngân hàng đã chọn'})` : 'Ví LoveTee'}
                  </p>
                  <ul className="text-xs text-gray-600 space-y-0.5">
                    {(req.lines || []).map((line) => (
                      <li key={line.invoiceDetailId}>• {line.productName} ({line.sku}) × {line.quantity} — {formatCurrency(line.returnedValue)}</li>
                    ))}
                  </ul>
                  {req.decisionNote && <p className="text-xs text-gray-600">Phản hồi từ shop: {req.decisionNote}</p>}
                  {req.status === 'pending' && (
                    <div className="pt-1">
                      <button type="button" onClick={() => cancelReturnReq(req)}
                        className="text-xs font-semibold text-red-600 hover:underline">
                        Huỷ yêu cầu trả hàng
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {(invoice.returns || []).map((ret) => (
                <div key={ret.returnId} className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 space-y-1.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-emerald-900">Phiếu hoàn trả {ret.returnCode}</span>
                    <span className="font-semibold text-emerald-700">Hoàn {formatCurrency(ret.refundAmount ?? ret.returnedValue)}</span>
                  </div>
                  <p className="text-xs text-emerald-800">
                    Phương thức: {ret.refundMethod === 'wallet' ? 'Ví LoveTee' : ret.refundMethod === 'bank_transfer' ? 'Chuyển khoản' : ret.refundMethod === 'cash' ? 'Tiền mặt' : 'Ghi nhận ngoài hệ thống'}
                    {ret.transferReference ? ` · Mã GD: ${ret.transferReference}` : ''}
                    {ret.exchangeInvoiceCode ? ` · Đổi sang ${ret.exchangeInvoiceCode}` : ''}
                  </p>
                  <p className="text-xs text-gray-600">Lý do: {ret.reason} · {formatDateTime(ret.createdAt, { seconds: false })}</p>
                </div>
              ))}
            </section>
          )}

          <section className="bg-white rounded-3xl border border-gray-100 p-6 text-sm">
            <h2 className="font-semibold text-gray-900 mb-2">Giao đến</h2>
            <p className="text-gray-800">{invoice.receiverName} · {invoice.receiverPhone}</p>
            <p className="text-gray-600">{invoice.receiverFullAddress}</p>
            {invoice.note && <p className="text-gray-500 mt-2">Ghi chú: {invoice.note}</p>}
          </section>
        </div>
        <aside className="space-y-6">
          <section className="bg-white rounded-3xl border border-gray-100 p-6 text-sm space-y-2">
            <div className="flex justify-between"><span className="text-gray-500">Tạm tính</span><MoneyText value={invoice.subtotalAmount} /></div>
            {Number(invoice.customizationFee) > 0 && <div className="flex justify-between"><span className="text-gray-500">Phí custom</span><MoneyText value={invoice.customizationFee} /></div>}
            {Number(invoice.discountAmount) > 0 && <div className="flex justify-between text-green-600"><span>Giảm giá</span><span>-<MoneyText value={invoice.discountAmount} /></span></div>}
            <div className="flex justify-between"><span className="text-gray-500">Vận chuyển</span>{Number(invoice.shippingFee) === 0 ? <span>Miễn phí</span> : <MoneyText value={invoice.shippingFee} />}</div>
            <div className="flex justify-between pt-2 border-t border-gray-100 text-base">
              <span className="font-semibold">Tổng</span><MoneyText value={invoice.grandTotal} className="font-bold text-primary-600" />
            </div>
            {Number(invoice.walletAmount) > 0 && (
              <div className="flex justify-between text-gray-600"><span>Đã trả bằng Ví LoveTee</span><span>-<MoneyText value={invoice.walletAmount} /></span></div>
            )}
            <p className="text-xs text-gray-400">Thanh toán: {[Number(invoice.walletAmount) > 0 && 'Ví LoveTee',
              invoice.paymentMethod !== 'wallet' && (PAYMENT_METHOD[invoice.paymentMethod] || invoice.paymentMethod)].filter(Boolean).join(' + ')}</p>
            {invoice.invoiceStatus !== 'cancelled' && invoice.invoiceStatus !== 'refunded' && (() => {
              const estPts = Number(invoice.estimatedPoints ?? calculateOrderPoints(invoice).points);
              const earnedPts = Number(invoice.pointsEarned ?? 0);
              const isPaid = invoice.paymentStatus === 'paid';
              return (
                <div className="flex justify-between items-center pt-2 border-t border-gray-100 text-xs">
                  <span className="text-gray-500 inline-flex items-center gap-1">
                    <Award className="w-3.5 h-3.5 text-primary-600" /> Điểm tích lũy
                  </span>
                  <span className="font-semibold text-primary-700 tabular-nums">
                    {isPaid
                      ? `+${(earnedPts || estPts).toLocaleString('vi-VN')} điểm (đã cộng)`
                      : `Dự kiến +${estPts.toLocaleString('vi-VN')} điểm`}
                  </span>
                </div>
              );
            })()}
          </section>
          <section className="bg-white rounded-3xl border border-gray-100 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Tiến trình</h2>
            <InvoiceTimeline histories={invoice.histories} />
          </section>
        </aside>
      </div>

      <Modal
        open={returnOpen}
        size="lg"
        title={`Yêu cầu trả hàng · ${invoice.invoiceCode}`}
        description="Chọn sản phẩm và số lượng bạn muốn trả lại (trong vòng 7 ngày kể từ khi nhận hàng)."
        onClose={() => !returnBusy && setReturnOpen(false)}
        closeDisabled={returnBusy}
        footer={(
          <>
            <button type="button" onClick={() => setReturnOpen(false)} disabled={returnBusy}
              className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Đóng</button>
            <button type="button" onClick={submitReturn} disabled={returnBusy || selectedReturnLines.length === 0}
              className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50">
              {returnBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              Gửi yêu cầu trả hàng ({formatCurrency(returnSummary.returnedValue)})
            </button>
          </>
        )}
      >
        <div className="space-y-4 text-sm">
          <ul className="divide-y divide-gray-100 border border-gray-100 rounded-2xl">
            {returnableLines.map((line) => (
              <li key={line.invoiceDetailId} className="p-3 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-gray-900">{line.productName}</p>
                  <p className="text-xs text-gray-500">
                    {line.option} · <span className="font-mono">{line.sku}</span> · Đã mua {line.sold}
                    {line.returned > 0 ? `, đã trả ${line.returned}` : ''}
                    {line.pending > 0 ? `, chờ duyệt ${line.pending}` : ''}
                  </p>
                  <p className="text-xs text-gray-500">Hoàn mỗi sản phẩm: <strong>{formatCurrency(line.unitValue)}</strong></p>
                </div>
                {line.returnable > 0 ? (
                  <QuantityStepper
                    value={returnQty[line.invoiceDetailId] || 0}
                    min={0}
                    max={line.returnable}
                    size="sm"
                    delay={100}
                    label={`Số lượng trả ${line.sku}`}
                    onCommit={(qty) => {
                      setReturnQty((prev) => ({ ...prev, [line.invoiceDetailId]: qty }));
                      setReturnError('');
                    }}
                  />
                ) : (
                  <span className="text-xs text-gray-400">Không còn lượt trả</span>
                )}
              </li>
            ))}
          </ul>

          <div>
            <p className="font-medium text-gray-700 mb-2">Lý do trả hàng</p>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {ONLINE_RETURN_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => { setReturnReason(preset); setReturnError(''); }}
                  className={`px-3 py-1 rounded-lg border text-xs font-medium ${returnReason === preset ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              value={returnReason}
              onChange={(e) => { setReturnReason(e.target.value); setReturnError(''); }}
              maxLength={255}
              placeholder="Mô tả chi tiết tình trạng sản phẩm..."
              className="input-field w-full"
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="font-medium text-gray-700 mb-1">Nhận tiền hoàn về</legend>
            <label className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer ${refundMethod === 'wallet' ? 'border-primary-500 bg-primary-50/60' : 'border-gray-200'}`}>
              <input type="radio" name="onlineRefundMethod" checked={refundMethod === 'wallet'}
                onChange={() => { setRefundMethod('wallet'); setReturnError(''); }} className="mt-1 accent-primary-600" />
              <Wallet className="w-5 h-5 text-primary-600 mt-0.5 shrink-0" />
              <span>
                <span className="block font-semibold text-gray-900">Ví LoveTee</span>
                <span className="block text-xs text-gray-500">Tiền hoàn cộng ngay vào ví khi shop duyệt, dùng mua đơn mới hoặc rút về ngân hàng.</span>
              </span>
            </label>
            <label className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer ${refundMethod === 'bank_transfer' ? 'border-primary-500 bg-primary-50/60' : 'border-gray-200'}`}>
              <input type="radio" name="onlineRefundMethod" checked={refundMethod === 'bank_transfer'}
                onChange={() => { setRefundMethod('bank_transfer'); setReturnError(''); }} className="mt-1 accent-primary-600" />
              <Landmark className="w-5 h-5 text-gray-600 mt-0.5 shrink-0" />
              <span className="flex-1">
                <span className="block font-semibold text-gray-900">Chuyển khoản ngân hàng</span>
                <span className="block text-xs text-gray-500">Chuyển về tài khoản ngân hàng đã liên kết của bạn.</span>
              </span>
            </label>
          </fieldset>

          {refundMethod === 'bank_transfer' && (
            <div className="rounded-xl bg-gray-50 p-3 space-y-2">
              {bankAccounts.length === 0 ? (
                <p className="text-xs text-amber-800">
                  Bạn chưa có tài khoản ngân hàng đã xác minh. Vui lòng thêm trong mục Ví LoveTee hoặc chọn hoàn về Ví LoveTee.
                </p>
              ) : (
                <label className="block">
                  <span className="block text-xs font-medium text-gray-700 mb-1">Tài khoản nhận tiền hoàn</span>
                  <select value={bankAccountId} onChange={(e) => { setBankAccountId(e.target.value); setReturnError(''); }} className="input-field w-full">
                    <option value="">Chọn tài khoản ngân hàng...</option>
                    {bankAccounts.map((acc) => (
                      <option key={acc.bankAccountId} value={acc.bankAccountId}>
                        {acc.bankName} · {acc.accountNumberMasked || acc.accountNumber} · {acc.accountHolder}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          <div className="rounded-xl border border-primary-100 bg-primary-50/40 p-3 flex justify-between items-center">
            <span className="text-gray-700 font-medium">Số tiền dự kiến hoàn</span>
            <strong className="text-lg text-primary-700">{formatCurrency(returnSummary.returnedValue)}</strong>
          </div>

          {returnError && <p role="alert" className="text-red-600 text-xs font-medium">{returnError}</p>}
        </div>
      </Modal>
    </div>
  );
};

export default InvoiceDetail;

