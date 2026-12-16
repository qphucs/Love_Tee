import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import invoiceApi from '../services/invoiceApi';
import useConfirm from '../hooks/useConfirm';
import useToast from '../hooks/useToast';
import useReorder from '../hooks/useReorder';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import EmptyState from '../components/shared/EmptyState';
import MoneyText from '../components/shared/MoneyText';
import InvoiceTimeline from '../components/shared/InvoiceTimeline';
import ShipmentTracker from '../components/invoices/ShipmentTracker';
import MyInvoiceReviews from '../components/reviews/MyInvoiceReviews';
import OrderTransferPanel from '../components/invoices/OrderTransferPanel';
import CancelWithRefundModal from '../components/invoices/CancelWithRefundModal';
import RefundSlips from '../components/invoices/RefundSlips';
import ReturnRequestSection from '../components/invoices/ReturnRequestSection';
import { bankAccountApi } from '../services/walletApi';
import formatCurrency from '../utils/formatCurrency';
import { INVOICE_STATUS, PAYMENT_STATUS } from '../utils/invoiceStatus';
import { formatDateTime } from '../utils/formatDate';
import { CUSTOMER_CANCEL_REASONS } from '../utils/cancelReasons';

const TRANSFER_POLL_MS = 5000;

const PAYMENT_METHOD = { cod: 'Khi nhận hàng (COD)', bank_transfer: 'Chuyển khoản', cash: 'Tiền mặt tại quầy', card_pos: 'Quẹt thẻ', vnpay: 'VNPay', momo: 'MoMo' };

/** /me/orders/:invoiceId — one order of the signed-in customer (inside "Tài khoản của tôi"). */
const InvoiceDetail = () => {
  const { invoiceId } = useParams();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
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

  // while the bank transfer is awaited, ask every 5 s: SePay's webhook marks the order paid as soon as the money arrives
  const awaiting = Boolean(invoice?.awaitingTransfer && invoice?.invoiceStatus === 'pending');
  useEffect(() => {
    if (!awaiting) return undefined;
    const poll = setInterval(() => {
      invoiceApi.getInvoice(invoiceId, { silent: true })
        .then((fresh) => {
          setInvoice(fresh);
          if (!fresh.awaitingTransfer && fresh.invoiceStatus !== 'cancelled') {
            toast.success(`Đã nhận thanh toán đơn ${fresh.invoiceCode}. Cảm ơn bạn!`);
          }
        })
        .catch(() => {});
    }, TRANSFER_POLL_MS);
    return () => clearInterval(poll);
  }, [awaiting, invoiceId, toast]);

  const simulateTransfer = () => confirm({
    title: 'Giả lập đã chuyển khoản?',
    message: `Chế độ demo: hệ thống gửi một giao dịch ${formatCurrency(invoice.transfer.amount)} với nội dung ${invoice.transfer.content} qua đúng luồng webhook.`,
    confirmText: 'Giả lập chuyển khoản',
    onConfirm: async () => {
      const fresh = await invoiceApi.simulateTransfer(invoiceId);
      setInvoice(fresh);
      if (!fresh.awaitingTransfer) toast.success(`Đã nhận thanh toán đơn ${fresh.invoiceCode}`);
    },
  });

  const [cancelling, setCancelling] = useState(false);

  const cancel = async () => {
    if (Number(invoice.paidOutsideWallet) > 0) {
      setCancelling(true); // already paid by transfer: the customer chooses where the money goes back
      return;
    }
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
          {invoice.items.some((item) => !item.customRequestId) && (
            <button type="button" onClick={() => reorder(invoice)}
              className="px-4 py-2.5 rounded-xl border border-warm-200 text-warm-800 text-sm font-semibold bg-white hover:bg-warm-50 inline-flex items-center gap-1.5">
              <RotateCcw className="w-4 h-4" /> Mua lại
            </button>
          )}
        </div>
      </div>

      {awaiting && (
        <OrderTransferPanel transfer={invoice.transfer} expiresAt={invoice.paymentExpiresAt} onSimulate={simulateTransfer} className="mb-6" />
      )}

      {/* Shipment tracking step-progress bar */}
      <ShipmentTracker invoice={invoice} className="mb-6" />

      <CancelWithRefundModal key={cancelling ? 'open' : 'closed'} open={cancelling} code={invoice.invoiceCode}
        paidOutsideWallet={Number(invoice.paidOutsideWallet)} walletAmount={Number(invoice.walletAmount) || 0}
        reasons={CUSTOMER_CANCEL_REASONS} loadAccounts={bankAccountApi.list} onClose={() => setCancelling(false)}
        onSubmit={async ({ reason, refundMethod, refundBankAccountId }) => {
          const cancelled = await invoiceApi.cancelInvoice(invoiceId, reason, { refundMethod, refundBankAccountId });
          setCancelling(false);
          setInvoice(cancelled);
          toast.success(refundMethod === 'bank_transfer'
            ? `Đã huỷ đơn ${invoice.invoiceCode}. Shop sẽ chuyển khoản hoàn tiền về tài khoản của bạn.`
            : `Đã huỷ đơn ${invoice.invoiceCode}. Tiền đã hoàn vào Ví LoveTee.`);
        }} />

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
          {invoice.invoiceStatus === 'completed' && <MyInvoiceReviews invoiceId={invoiceId} />}
          <section className="bg-white rounded-3xl border border-gray-100 p-6 text-sm">
            <h2 className="font-semibold text-gray-900 mb-2">Giao đến</h2>
            <p className="text-gray-800">{invoice.receiverName} · {invoice.receiverPhone}</p>
            <p className="text-gray-600">{invoice.receiverFullAddress}</p>
            {invoice.note && <p className="text-gray-500 mt-2">Ghi chú: {invoice.note}</p>}
          </section>
        </div>
        <aside className="space-y-6">
          {invoice.invoiceStatus === 'completed' && <ReturnRequestSection invoiceId={invoiceId} />}
          <RefundSlips refunds={invoice.refunds} />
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
          </section>
          <section className="bg-white rounded-3xl border border-gray-100 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Tiến trình</h2>
            <InvoiceTimeline histories={invoice.histories} />
          </section>
        </aside>
      </div>
    </div>
  );
};

export default InvoiceDetail;
