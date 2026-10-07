import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Loader2, Paintbrush } from 'lucide-react';
import invoiceApi from '../services/invoiceApi';
import Modal from '../components/ui/Modal';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import EmptyState from '../components/shared/EmptyState';
import MoneyText from '../components/shared/MoneyText';
import InvoiceTimeline from '../components/shared/InvoiceTimeline';
import { INVOICE_STATUS, PAYMENT_STATUS } from '../utils/invoiceStatus';
import { formatDateTime } from '../utils/formatDate';

/** /orders/:invoiceId — one order of the signed-in customer. */
const InvoiceDetail = () => {
  const { invoiceId } = useParams();
  const location = useLocation();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [notice, setNotice] = useState(location.state?.justOrdered ? 'Đặt hàng thành công! Shop sẽ sớm xác nhận đơn của bạn.' : '');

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

  const cancel = async () => {
    if (!reason.trim()) {
      setReasonError('Vui lòng nhập lý do hủy');
      return;
    }
    setCancelling(true);
    try {
      setInvoice(await invoiceApi.cancelInvoice(invoiceId, reason.trim()));
      setCancelOpen(false);
      setNotice('Đã hủy đơn hàng.');
    } catch (err) {
      setReasonError(err.message);
    } finally {
      setCancelling(false);
    }
  };

  if (loading) return <Loading text="Đang tải đơn hàng..." />;
  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        {error.status === 404
          ? <EmptyState title="Không tìm thấy đơn hàng" description="Đơn hàng không tồn tại hoặc không thuộc tài khoản của bạn." actionText="Đơn hàng của tôi" actionLink="/orders" />
          : <ErrorState title="Không tải được đơn hàng" message={error.message} onRetry={load} />}
      </div>
    );
  }

  const status = INVOICE_STATUS[invoice.invoiceStatus] || { label: invoice.invoiceStatus, badge: 'bg-gray-100 text-gray-600' };
  const cancellable = ['pending', 'confirmed'].includes(invoice.invoiceStatus);
  const customRequestIds = [...new Set(invoice.items.map((item) => item.customRequestId).filter(Boolean))];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <Link to="/orders" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-primary-600 mb-4">
        <ArrowLeft className="w-4 h-4" /> Đơn hàng của tôi
      </Link>
      {notice && (
        <div role="status" className="mb-6 rounded-2xl bg-green-50 border border-green-200 p-4 text-sm text-green-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {notice}
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold font-mono text-gray-900">{invoice.invoiceCode}</h1>
            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${status.badge}`}>{status.label}</span>
          </div>
          <p className="text-sm text-gray-500 mt-1">Đặt lúc {formatDateTime(invoice.createdAt)} · {PAYMENT_STATUS[invoice.paymentStatus] || invoice.paymentStatus}</p>
        </div>
        {cancellable && (
          <button type="button" onClick={() => setCancelOpen(true)} className="px-4 py-2.5 rounded-xl border border-red-200 text-red-600 text-sm font-semibold bg-white hover:bg-red-50">
            Hủy đơn hàng
          </button>
        )}
      </div>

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
            {customRequestIds.map((requestId) => (
              <Link key={requestId} to={`/me/custom-requests/${requestId}`} className="mt-3 inline-flex items-center gap-1.5 text-sm text-primary-600 font-medium hover:underline">
                <Paintbrush className="w-4 h-4" /> Xem yêu cầu custom
              </Link>
            ))}
          </section>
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
            <p className="text-xs text-gray-400">Thanh toán: {invoice.paymentMethod === 'cod' ? 'Khi nhận hàng (COD)' : 'Chuyển khoản'}</p>
          </section>
          <section className="bg-white rounded-3xl border border-gray-100 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Tiến trình</h2>
            <InvoiceTimeline histories={invoice.histories} />
          </section>
        </aside>
      </div>

      <Modal
        open={cancelOpen}
        title="Hủy đơn hàng?"
        size="sm"
        onClose={() => setCancelOpen(false)}
        closeDisabled={cancelling}
        footer={(
          <>
            <button type="button" onClick={() => setCancelOpen(false)} disabled={cancelling} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Không hủy</button>
            <button type="button" onClick={cancel} disabled={cancelling} className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
              {cancelling && <Loader2 className="w-4 h-4 animate-spin" />} Xác nhận hủy
            </button>
          </>
        )}
      >
        <label htmlFor="cancelInvoiceReason" className="block text-sm text-gray-600 mb-2">Lý do hủy *</label>
        <textarea id="cancelInvoiceReason" rows={3} maxLength={1000} value={reason}
          onChange={(event) => { setReason(event.target.value); setReasonError(''); }} className="input-field resize-y" />
        {reasonError && <p className="text-xs text-red-600 mt-1">{reasonError}</p>}
      </Modal>
    </div>
  );
};

export default InvoiceDetail;
