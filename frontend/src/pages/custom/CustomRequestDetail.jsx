import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Clock, Loader2, PackageCheck, Pencil, ShoppingBag, XCircle } from 'lucide-react';
import useCustomRequest from '../../hooks/useCustomRequest';
import customRequestApi from '../../services/customRequestApi';
import CustomShirtPreview from '../../components/custom/CustomShirtPreview';
import CustomStatusBadge from '../../components/custom/CustomStatusBadge';
import CustomStatusTimeline from '../../components/custom/CustomStatusTimeline';
import { toPreviewItem } from '../../components/custom/previewItem';
import { fontDefinition } from '../../components/custom/shirtRendering';
import Modal from '../../components/ui/Modal';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import EmptyState from '../../components/shared/EmptyState';
import MoneyText from '../../components/shared/MoneyText';
import { formatCountdown, formatDateTime } from '../../utils/formatDate';

/** /me/custom-requests/:id — one custom request of the signed-in customer. */
const CustomRequestDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { request, histories, loading, error, reload } = useCustomRequest(id);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [actionError, setActionError] = useState('');
  const [now, setNow] = useState(() => Date.now());

  // refresh the countdown every minute
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  if (loading) return <Loading text="Đang tải yêu cầu..." />;
  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        {error.status === 404 ? (
          <EmptyState title="Không tìm thấy yêu cầu" description="Yêu cầu không tồn tại hoặc không thuộc tài khoản của bạn."
            actionText="Yêu cầu của tôi" actionLink="/me/custom-requests" />
        ) : (
          <ErrorState title="Không tải được yêu cầu" message={error.message} onRetry={reload} />
        )}
      </div>
    );
  }

  const can = (action) => request.allowedActions.includes(action);
  const countdown = request.status === 'approved' ? formatCountdown(request.quoteExpiresAt, now) : null;

  const confirmCancel = async () => {
    setCancelling(true);
    setActionError('');
    try {
      await customRequestApi.cancel(request.customRequestId, cancelReason.trim() || null);
      setCancelOpen(false);
      await reload();
    } catch (err) {
      setActionError(err.message);
      setCancelOpen(false);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <Link to="/me/custom-requests" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-primary-600 mb-4">
        <ArrowLeft className="w-4 h-4" /> Yêu cầu của tôi
      </Link>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 font-mono">{request.requestCode}</h1>
            <CustomStatusBadge status={request.status} label={request.statusLabel} />
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {request.product?.productName} · {request.items.length} áo · tạo lúc {formatDateTime(request.createdAt)}
            {request.couple ? ` · ${request.couple.coupleName}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {(can('EDIT') || can('RESUBMIT')) && (
            <button type="button" onClick={() => navigate(`/custom/${request.product.productId}?edit=${request.customRequestId}`)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-semibold hover:bg-gray-50">
              <Pencil className="w-4 h-4" /> {can('RESUBMIT') ? 'Sửa và gửi lại' : 'Sửa yêu cầu'}
            </button>
          )}
          {can('CANCEL') && (
            <button type="button" onClick={() => setCancelOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 text-red-600 bg-white text-sm font-semibold hover:bg-red-50">
              <XCircle className="w-4 h-4" /> Hủy yêu cầu
            </button>
          )}
          {can('CREATE_INVOICE') && (
            <button type="button" onClick={() => navigate(`/custom-requests/${request.customRequestId}/checkout`)}
              className="btn-primary py-2.5 text-sm inline-flex items-center gap-2">
              <ShoppingBag className="w-4 h-4" /> Đặt hàng
            </button>
          )}
        </div>
      </div>

      {actionError && <div role="alert" className="mb-6 rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">{actionError}</div>}
      {request.status === 'revision_required' && request.staffNote && (
        <div className="mb-6 rounded-2xl border border-orange-200 bg-orange-50 p-4 flex gap-3">
          <AlertTriangle className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-orange-800">Shop đề nghị chỉnh sửa</p>
            <p className="text-sm text-orange-700 whitespace-pre-line">{request.staffNote}</p>
          </div>
        </div>
      )}
      {request.status === 'rejected' && request.staffNote && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <span className="font-semibold">Lý do từ chối:</span> {request.staffNote}
        </div>
      )}
      {request.status === 'expired' && (
        <div className="mb-6 rounded-2xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-700">
          Báo giá đã hết hạn. Bấm “Sửa và gửi lại” để shop duyệt lại.
        </div>
      )}
      {request.invoice && (
        <div className="mb-6 rounded-2xl border border-sky-200 bg-sky-50 p-4 flex flex-wrap items-center gap-3 text-sm">
          <PackageCheck className="w-5 h-5 text-sky-600" />
          <span className="text-sky-800">
            {request.invoice.inEffect ? 'Đã đặt hàng' : 'Hóa đơn trước đã hủy'} — <span className="font-mono font-semibold">{request.invoice.invoiceCode}</span> ({request.invoice.invoiceStatusLabel})
          </span>
          <Link to={`/orders/${request.invoice.invoiceId}`} className="ml-auto font-semibold text-sky-700 hover:underline">Xem đơn hàng</Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {request.items.map((item) => {
            const previewItem = toPreviewItem(item);
            return (
              <section key={item.itemId} className="bg-white rounded-3xl border border-gray-100 p-5">
                <h2 className="font-semibold text-gray-900 mb-4">{item.wearerLabel || `Áo ${item.displayOrder}`}</h2>
                <div className="flex flex-col sm:flex-row gap-5">
                  <div className="grid grid-cols-2 gap-3 sm:w-80 shrink-0">
                    <CustomShirtPreview color={item.variant.color} item={previewItem} view="front" size="lg" label="Mặt trước" />
                    <CustomShirtPreview color={item.variant.color} item={previewItem} view="back" size="lg" label="Mặt sau" />
                  </div>
                  <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 text-sm content-start">
                    <dt className="text-gray-500">Size / Màu</dt><dd className="text-gray-900">{item.variant.size} / {item.variant.color}</dd>
                    <dt className="text-gray-500">Kiểu</dt><dd className="text-gray-900">{item.customTypeLabel} · {item.placementLabel}</dd>
                    {item.textContent && (
                      <>
                        <dt className="text-gray-500">Chữ</dt>
                        <dd className="text-gray-900 text-lg" style={{ fontFamily: fontDefinition(item.fontStyle).family }}>{item.textContent}</dd>
                      </>
                    )}
                    {item.textColor && (
                      <>
                        <dt className="text-gray-500">Màu chữ</dt>
                        <dd><span className="inline-block w-5 h-5 rounded-full border border-gray-200 align-middle" style={{ backgroundColor: item.textColor }} /> {item.textColor}</dd>
                      </>
                    )}
                    <dt className="text-gray-500">Có hình</dt><dd className="text-gray-900">{item.imageUrl ? 'Có' : 'Không'}</dd>
                    <dt className="text-gray-500">Giá áo</dt><dd><MoneyText value={item.variant.unitPrice} className="text-gray-900" /></dd>
                    <dt className="text-gray-500">Phí custom dự kiến</dt><dd><MoneyText value={item.estimatedItemFee} className="text-gray-900" /></dd>
                  </dl>
                </div>
              </section>
            );
          })}
          {request.customerNote && (
            <section className="bg-white rounded-3xl border border-gray-100 p-5 text-sm">
              <h2 className="font-semibold text-gray-900 mb-2">Ghi chú của bạn</h2>
              <p className="text-gray-700 whitespace-pre-line">{request.customerNote}</p>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section className="bg-white rounded-3xl border border-gray-100 p-5 text-sm space-y-2">
            <h2 className="font-semibold text-gray-900 mb-2">Chi phí</h2>
            <div className="flex justify-between"><span className="text-gray-500">Giá áo</span><MoneyText value={request.goodsTotal} /></div>
            <div className="flex justify-between">
              <span className="text-gray-500">Phí custom {request.isQuoted ? '(đã chốt)' : '(dự kiến)'}</span>
              <MoneyText value={request.isQuoted ? request.extraFee : request.estimatedFee} />
            </div>
            <div className="flex justify-between pt-2 border-t border-gray-100 text-base">
              <span className="font-semibold">Tổng</span>
              <MoneyText value={request.estimatedTotal} className="font-bold text-primary-600" />
            </div>
            <p className="text-xs text-gray-400">Chưa gồm phí vận chuyển và giảm giá.</p>
            {countdown && !request.invoice?.inEffect && (
              <p className="flex items-center gap-1.5 text-emerald-700 bg-emerald-50 rounded-xl px-3 py-2 font-medium">
                <Clock className="w-4 h-4" /> Hạn đặt hàng: {formatDateTime(request.quoteExpiresAt)} ({countdown})
              </p>
            )}
          </section>
          <section className="bg-white rounded-3xl border border-gray-100 p-5">
            <h2 className="font-semibold text-gray-900 mb-4">Tiến trình</h2>
            <CustomStatusTimeline histories={histories} />
          </section>
        </aside>
      </div>

      <Modal
        open={cancelOpen}
        title="Hủy yêu cầu custom?"
        size="sm"
        onClose={() => setCancelOpen(false)}
        closeDisabled={cancelling}
        footer={(
          <>
            <button type="button" onClick={() => setCancelOpen(false)} disabled={cancelling} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Không hủy</button>
            <button type="button" onClick={confirmCancel} disabled={cancelling} className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
              {cancelling && <Loader2 className="w-4 h-4 animate-spin" />} Xác nhận hủy
            </button>
          </>
        )}
      >
        <label htmlFor="cancelReason" className="block text-sm text-gray-600 mb-2">Lý do (không bắt buộc)</label>
        <textarea id="cancelReason" rows={3} maxLength={1000} value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} className="input-field resize-y" />
      </Modal>
    </div>
  );
};

export default CustomRequestDetail;
