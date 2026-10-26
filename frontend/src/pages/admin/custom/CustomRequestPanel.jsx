import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, ExternalLink, Loader2, X } from 'lucide-react';
import CustomShirtPreview from '../../../components/custom/CustomShirtPreview';
import CustomStatusBadge from '../../../components/custom/CustomStatusBadge';
import CustomStatusTimeline from '../../../components/custom/CustomStatusTimeline';
import { toPreviewItem } from '../../../components/custom/previewItem';
import { fontDefinition } from '../../../components/custom/shirtRendering';
import MoneyText from '../../../components/shared/MoneyText';
import Loading from '../../../components/shared/Loading';
import ErrorState from '../../../components/shared/ErrorState';
import { assetUrl } from '../../../services/apiClient';
import { STAFF_ACTIONS } from '../../../utils/customRequestConstants';
import { formatDateTime } from '../../../utils/formatDate';

const FONT_LABELS = {
  be_vietnam_pro: 'Be Vietnam Pro', dancing_script: 'Dancing Script', pacifico: 'Pacifico',
  playfair_display: 'Playfair Display', lobster: 'Lobster',
};

const ShirtCard = ({ item }) => {
  const [view, setView] = useState(item.placement === 'back_center' ? 'back' : 'front');
  const previewItem = useMemo(() => toPreviewItem(item), [item]);
  const original = assetUrl(item.imageUrl);
  return (
    <div className="border border-gray-100 rounded-2xl p-4">
      <p className="font-semibold text-gray-900 mb-3">{item.wearerLabel || `Áo ${item.displayOrder}`}</p>
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="space-y-2 sm:w-48 shrink-0">
          <CustomShirtPreview color={item.variant.color} item={previewItem} view={view} size="lg" label="Demo hệ thống vẽ" />
          <div className="flex gap-1 justify-center">
            {['front', 'back'].map((side) => (
              <button key={side} type="button" onClick={() => setView(side)}
                className={`px-2 py-1 rounded-full text-[11px] ${view === side ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600'}`}>
                {side === 'front' ? 'Trước' : 'Sau'}
              </button>
            ))}
          </div>
          {item.previewUrl && (
            <a href={assetUrl(item.previewUrl)} target="_blank" rel="noreferrer" className="block">
              <img src={assetUrl(item.previewUrl)} alt="Ảnh demo khách đã xem" className="w-full rounded-xl border border-gray-100" />
              <span className="block text-[11px] text-center text-gray-500 mt-1">Ảnh demo khách đã xem</span>
            </a>
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-3">
          {original && (
            <div className="flex items-center gap-3">
              <a href={original} target="_blank" rel="noreferrer" title="Xem ảnh gốc phóng to">
                <img src={original} alt="Ảnh gốc khách gửi" className="w-20 h-20 object-contain rounded-xl border border-gray-100 bg-gray-50" />
              </a>
              <div className="flex flex-col gap-1 text-sm">
                <a href={original} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary-600 hover:underline"><ExternalLink className="w-3.5 h-3.5" /> Xem phóng to</a>
                <a href={original} download className="inline-flex items-center gap-1 text-primary-600 hover:underline"><Download className="w-3.5 h-3.5" /> Tải ảnh gốc</a>
              </div>
            </div>
          )}
          <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-gray-500">Kiểu / vị trí</dt><dd>{item.customTypeLabel} · {item.placementLabel}</dd>
            <dt className="text-gray-500">Chữ</dt>
            <dd className="text-lg leading-snug break-words" style={{ fontFamily: fontDefinition(item.fontStyle).family }}>{item.textContent || '—'}</dd>
            <dt className="text-gray-500">Font</dt><dd>{FONT_LABELS[item.fontStyle] || item.fontStyle || '—'}</dd>
            <dt className="text-gray-500">Màu chữ</dt>
            <dd>{item.textColor ? <><span className="inline-block w-4 h-4 rounded-full border align-middle" style={{ backgroundColor: item.textColor }} /> {item.textColor}</> : 'Tự động'}</dd>
            <dt className="text-gray-500">Size / màu áo</dt><dd>{item.variant.size} / {item.variant.color}</dd>
            <dt className="text-gray-500">SKU</dt><dd className="font-mono text-xs">{item.variant.sku}</dd>
            <dt className="text-gray-500">Tồn kho</dt>
            <dd className={item.variant.inStock ? 'text-gray-900' : 'text-red-600 font-semibold'}>{item.variant.stockQuantity}{item.variant.isActive ? '' : ' (ngừng bán)'}</dd>
            <dt className="text-gray-500">Phí dự kiến</dt><dd><MoneyText value={item.estimatedItemFee} /></dd>
          </dl>
        </div>
      </div>
    </div>
  );
};

/** Right-hand detail panel of the admin custom requests page. */
const CustomRequestPanel = ({ request, histories, loading, error, onRetry, onClose, onAction, actionBusy }) => {
  if (loading) return <Loading text="Đang tải chi tiết..." />;
  if (error) return <ErrorState title="Không tải được yêu cầu" message={error.message} onRetry={onRetry} />;
  if (!request) {
    return <p className="text-sm text-gray-500 text-center py-16">Chọn một yêu cầu để xem chi tiết.</p>;
  }

  const actions = request.allowedActions || [];
  const readOnly = actions.length === 0 && !request.printingBlockedReason;
  const showDisabledPrint = request.status === 'approved' && !actions.includes('START_PRINTING') && request.printingBlockedReason;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold font-mono text-gray-900">{request.requestCode}</h2>
            <CustomStatusBadge status={request.status} label={request.statusLabel} />
          </div>
          <p className="text-sm text-gray-500">{request.product?.productName} · {request.items.length} áo · gửi lúc {formatDateTime(request.createdAt)}</p>
        </div>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100" aria-label="Đóng chi tiết">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {actions.map((action) => {
          const config = STAFF_ACTIONS[action];
          if (!config) return null;
          const danger = action === 'REJECT';
          return (
            <button key={action} type="button" onClick={() => onAction(action)} disabled={Boolean(actionBusy)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-60 ${danger
                ? 'border border-red-200 text-red-600 bg-white hover:bg-red-50'
                : action === 'REQUEST_REVISION' ? 'border border-orange-200 text-orange-700 bg-white hover:bg-orange-50'
                  : 'bg-primary-600 text-white hover:bg-primary-700'}`}>
              {actionBusy === action && <Loader2 className="w-4 h-4 animate-spin" />} {config.label}
            </button>
          );
        })}
        {showDisabledPrint && (
          <span title={request.printingBlockedReason} className="inline-flex">
            <button type="button" disabled aria-describedby="print-blocked-reason" className="px-4 py-2 rounded-xl text-sm font-semibold bg-gray-100 text-gray-400 cursor-not-allowed">
              Bắt đầu in
            </button>
          </span>
        )}
        {showDisabledPrint && <span id="print-blocked-reason" className="self-center text-xs text-gray-500">{request.printingBlockedReason}</span>}
        {readOnly && <span className="text-xs text-gray-400 self-center">Không có thao tác cho trạng thái/quyền hiện tại.</span>}
      </div>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-gray-50 rounded-2xl p-4">
        <div>
          <p className="text-gray-500">Khách hàng</p>
          <p className="font-medium text-gray-900">{request.customer?.fullName || '—'}</p>
          <p className="text-gray-600">{request.customer?.phone} {request.customer?.email ? `· ${request.customer.email}` : ''}</p>
        </div>
        <div>
          <p className="text-gray-500">Cặp đôi</p>
          <p className="font-medium text-gray-900">{request.couple?.coupleName || '—'}</p>
        </div>
        <div>
          <p className="text-gray-500">Phí custom</p>
          <p className="font-medium text-gray-900">
            Dự kiến <MoneyText value={request.estimatedFee} />
            {request.isQuoted && <> · Chốt <MoneyText value={request.extraFee} className="text-emerald-700" /></>}
          </p>
          <p className="text-gray-600">Tổng dự kiến <MoneyText value={request.estimatedTotal} /></p>
        </div>
        <div>
          <p className="text-gray-500">Hạn báo giá / người xử lý</p>
          <p className="font-medium text-gray-900">{request.quoteExpiresAt ? formatDateTime(request.quoteExpiresAt) : '—'}</p>
          <p className="text-gray-600">{request.handledBy?.fullName || 'Chưa có'}</p>
        </div>
        <div className="sm:col-span-2">
          <p className="text-gray-500">Hóa đơn liên kết</p>
          {request.invoice ? (
            <Link to={`/admin/invoices?id=${request.invoice.invoiceId}`} className="font-medium text-primary-600 hover:underline">
              {request.invoice.invoiceCode} · {request.invoice.invoiceStatusLabel}{request.invoice.inEffect ? '' : ' (không còn hiệu lực)'}
            </Link>
          ) : <p className="font-medium text-gray-900">Chưa có</p>}
        </div>
        {request.customerNote && (
          <div className="sm:col-span-2">
            <p className="text-gray-500">Ghi chú của khách</p>
            <p className="text-gray-800 whitespace-pre-line">{request.customerNote}</p>
          </div>
        )}
        {request.staffNote && (
          <div className="sm:col-span-2">
            <p className="text-gray-500">Ghi chú của shop</p>
            <p className="text-gray-800 whitespace-pre-line">{request.staffNote}</p>
          </div>
        )}
      </section>

      <section className="space-y-3">
        {request.items.map((item) => <ShirtCard key={item.itemId} item={item} />)}
      </section>

      <section>
        <h3 className="font-semibold text-gray-900 mb-3">Lịch sử</h3>
        <CustomStatusTimeline histories={histories} />
      </section>
    </div>
  );
};

export default CustomRequestPanel;
