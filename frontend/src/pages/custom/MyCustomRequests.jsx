import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Paintbrush, ChevronLeft, ChevronRight } from 'lucide-react';
import customRequestApi from '../../services/customRequestApi';
import CustomShirtPreview from '../../components/custom/CustomShirtPreview';
import CustomStatusBadge from '../../components/custom/CustomStatusBadge';
import { toPreviewItem } from '../../components/custom/previewItem';
import ErrorState from '../../components/shared/ErrorState';
import EmptyState from '../../components/shared/EmptyState';
import { CUSTOMER_TABS, CUSTOM_TYPE_LABELS } from '../../utils/customRequestConstants';
import { formatDate, formatDateTime } from '../../utils/formatDate';

const PAGE_SIZE = 6;

const SkeletonCard = () => (
  <div className="bg-white rounded-3xl border border-gray-100 p-5 animate-pulse flex gap-4">
    <div className="w-24 h-28 bg-gray-100 rounded-xl" />
    <div className="flex-1 space-y-3">
      <div className="h-4 bg-gray-100 rounded w-1/3" />
      <div className="h-3 bg-gray-100 rounded w-2/3" />
      <div className="h-3 bg-gray-100 rounded w-1/2" />
    </div>
  </div>
);

/** /me/custom-requests — the customer's custom requests by status tab. */
const MyCustomRequests = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabKey = searchParams.get('tab') || 'all';
  const page = Number(searchParams.get('page')) || 0;
  const tab = CUSTOMER_TABS.find((item) => item.key === tabKey) || CUSTOMER_TABS[0];
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setResult(await customRequestApi.getMine({
        status: tab.statuses.join(',') || undefined,
        page,
        size: PAGE_SIZE,
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [tab, page]);

  useEffect(() => {
    load();
  }, [load]);

  const goTo = (changes) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    setSearchParams(next);
  };

  const items = result?.items || [];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Yêu cầu áo custom</h1>
          <p className="text-sm text-gray-500 mt-1">Theo dõi thiết kế, báo giá và đặt hàng áo cặp in/thêu theo yêu cầu.</p>
        </div>
        <Link to="/products?allowCustomization=true" className="btn-primary text-sm py-2.5 inline-flex items-center gap-2">
          <Paintbrush className="w-4 h-4" /> Tạo áo custom
        </Link>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2 mb-6" role="tablist">
        {CUSTOMER_TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={item.key === tab.key}
            onClick={() => goTo({ tab: item.key === 'all' ? '' : item.key, page: '' })}
            className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap ${item.key === tab.key ? 'bg-primary-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4">{[0, 1, 2].map((index) => <SkeletonCard key={index} />)}</div>
      ) : error ? (
        <ErrorState title="Không tải được yêu cầu" message={error} onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Paintbrush}
          title="Chưa có yêu cầu nào"
          description="Thiết kế áo cặp với tên, ngày kỷ niệm hoặc hình ảnh của riêng hai bạn."
          actionText="Tạo áo custom"
          actionLink="/products?allowCustomization=true"
        />
      ) : (
        <div className="space-y-4">
          {items.map((request) => (
            <Link
              key={request.customRequestId}
              to={`/me/custom-requests/${request.customRequestId}`}
              className="block bg-white rounded-3xl border border-gray-100 shadow-sm p-5 hover:shadow-md transition-shadow"
            >
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex gap-2 shrink-0">
                  {request.items.map((item) => (
                    <CustomShirtPreview key={item.displayOrder} color={item.color} item={toPreviewItem(item)} size="sm" preferPreviewImage
                      view={item.placement === 'back_center' ? 'back' : 'front'} />
                  ))}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="font-mono font-bold text-gray-900">{request.requestCode}</span>
                    <CustomStatusBadge status={request.status} label={request.statusLabel} />
                  </div>
                  <p className="text-sm text-gray-700 font-medium">{request.product?.productName} · {request.items.length} áo</p>
                  <ul className="text-xs text-gray-500 mt-1 space-y-0.5">
                    {request.items.map((item) => (
                      <li key={item.displayOrder} className="truncate">
                        {item.wearerLabel || `Áo ${item.displayOrder}`}: {item.color} / {item.size} · {CUSTOM_TYPE_LABELS[item.customType]}
                        {item.textContent ? ` · “${item.textContent}”` : ''}
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-x-4 text-xs text-gray-400 mt-2">
                    <span>Cập nhật {formatDateTime(request.updatedAt)}</span>
                    {request.status === 'approved' && request.quoteExpiresAt && (
                      <span className="text-emerald-600 font-semibold">Hạn đặt: {formatDate(request.quoteExpiresAt)}</span>
                    )}
                    {request.invoiceCode && <span>Đơn {request.invoiceCode}</span>}
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {!loading && !error && result?.totalPages > 1 && (
        <div className="flex justify-center items-center gap-3 mt-8">
          <button type="button" disabled={page === 0} onClick={() => goTo({ page: page - 1 || '' })} className="p-2 rounded-xl border border-gray-200 bg-white disabled:opacity-40" aria-label="Trang trước">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm text-gray-600">Trang {page + 1}/{result.totalPages}</span>
          <button type="button" disabled={page >= result.totalPages - 1} onClick={() => goTo({ page: page + 1 })} className="p-2 rounded-xl border border-gray-200 bg-white disabled:opacity-40" aria-label="Trang sau">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

export default MyCustomRequests;
