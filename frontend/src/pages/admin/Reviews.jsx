import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, MessageSquareText } from 'lucide-react';
import ReviewImages from '../../components/reviews/ReviewImages';
import useListQuery from '../../hooks/useListQuery';
import useToast from '../../hooks/useToast';
import SearchBox from '../../components/shared/SearchBox';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import { Stars } from '../../components/reviews/Stars';
import { reviewApi } from '../../services/reviewApi';
import { formatDateTime } from '../../utils/formatDate';

/**
 * /admin/reviews — "Đánh giá sản phẩm": every review of the customers (only buyers of a completed order can write
 * one). A review that is not suitable is hidden: it leaves the product page and the average, nothing is deleted.
 */
const Reviews = () => {
  const toast = useToast();
  const list = useListQuery({
    defaults: { rating: '', visible: '', withImages: '' },
    prefix: 'rv',
    fetcher: ({ keyword, rating, visible, withImages, page, size }, options) => reviewApi.getAdminReviews({
      keyword: keyword || undefined, rating: rating || undefined, visible: visible || undefined,
      withImages: withImages || undefined, page, size,
    }, options),
  });
  const { params, setParams, setPage, setSize, result, loading, error, reload } = list;
  const [busyId, setBusyId] = useState(null);
  const items = result?.items || [];

  const toggle = async (review) => {
    setBusyId(review.reviewId);
    try {
      if (review.visible) await reviewApi.hide(review.reviewId);
      else await reviewApi.show(review.reviewId);
      toast.success(review.visible ? 'Đã ẩn đánh giá khỏi trang sản phẩm' : 'Đã hiện lại đánh giá');
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const toggleImage = async (image) => {
    setBusyId(`img-${image.imageId}`);
    try {
      if (image.hidden) await reviewApi.showImage(image.imageId);
      else await reviewApi.hideImage(image.imageId);
      toast.success(image.hidden ? 'Đã hiện lại ảnh' : 'Đã ẩn ảnh khỏi trang sản phẩm');
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const select = 'px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white';
  return (
    <div className="list-page space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900 inline-flex items-center gap-2"><MessageSquareText className="w-5 h-5 text-primary-500" /> Đánh giá sản phẩm</h2>
        <p className="text-sm text-gray-500 mt-1">Chỉ khách đã mua (đơn hoàn thành) mới đánh giá được. Đánh giá bị ẩn không hiện trên trang sản phẩm và không tính vào điểm trung bình.</p>
      </div>
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-wrap items-center gap-3">
        <SearchBox {...list.search} className="flex-1 min-w-[220px]" placeholder="Tìm theo sản phẩm, khách, mã hoá đơn, nội dung…" ariaLabel="Tìm đánh giá" />
        <select value={params.rating} onChange={(event) => setParams({ rating: event.target.value })} aria-label="Số sao" className={select}>
          <option value="">Mọi số sao</option>
          {[5, 4, 3, 2, 1].map((star) => <option key={star} value={star}>{star} sao</option>)}
        </select>
        <select value={params.visible} onChange={(event) => setParams({ visible: event.target.value })} aria-label="Trạng thái" className={select}>
          <option value="">Đang hiện và đã ẩn</option>
          <option value="true">Đang hiện</option>
          <option value="false">Đã ẩn</option>
        </select>
        <select value={params.withImages} onChange={(event) => setParams({ withImages: event.target.value })} aria-label="Hình ảnh" className={select}>
          <option value="">Có hoặc không ảnh</option>
          <option value="true">Có hình ảnh</option>
        </select>
      </div>
      <div className="list-card bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !result ? <Loading text="Đang tải đánh giá..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được đánh giá" message={error.message} onRetry={reload} /></div>
        ) : items.length === 0 ? <p className="py-12 text-center text-sm text-gray-500">Chưa có đánh giá nào.</p> : (
          <ul className={`list-scroll divide-y divide-gray-50 ${loading ? 'opacity-60' : ''}`}>
            {items.map((review) => (
              <li key={review.reviewId} className={`p-4 flex flex-col sm:flex-row sm:items-start gap-3 ${review.visible ? '' : 'bg-gray-50'}`}>
                <div className="flex-1 min-w-0 text-sm">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars value={review.rating} size={14} />
                    <Link to={`/products/${review.productId}`} target="_blank" className="font-semibold text-gray-900 hover:text-primary-600">{review.productName}</Link>
                    {!review.visible && <span className="text-[11px] font-semibold rounded-full bg-gray-200 text-gray-600 px-2 py-0.5">Đã ẩn</span>}
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    {review.customerName} · đơn <span className="font-mono">{review.invoiceCode}</span> · {formatDateTime(review.createdAt, { seconds: false })}{review.updatedAt && ` · sửa lúc ${formatDateTime(review.updatedAt, { seconds: false })}`}
                  </p>
                  {review.comment ? <p className="mt-2 text-gray-700 whitespace-pre-line break-words">{review.comment}</p>
                    : <p className="mt-2 text-xs text-gray-400">(không có nhận xét)</p>}
                  <ReviewImages images={review.images} size="w-20 h-20" className="mt-3"
                    renderBadge={(image) => image.hidden && <span className="absolute top-1 left-1 text-[10px] font-semibold rounded-full bg-gray-800/80 text-white px-1.5">Đã ẩn</span>}
                    renderAction={(image) => (
                      <button type="button" onClick={() => toggleImage(image)} disabled={busyId === `img-${image.imageId}`}
                        className="text-[11px] text-gray-600 hover:text-primary-600 inline-flex items-center gap-1 disabled:opacity-50">
                        {image.hidden ? <><Eye className="w-3 h-3" /> Hiện ảnh</> : <><EyeOff className="w-3 h-3" /> Ẩn ảnh</>}
                      </button>
                    )} />
                </div>
                <button type="button" onClick={() => toggle(review)} disabled={busyId === review.reviewId}
                  className="shrink-0 px-3 py-1.5 rounded-xl border border-gray-200 text-sm inline-flex items-center gap-1.5 hover:bg-gray-50 disabled:opacity-50">
                  {review.visible ? <><EyeOff className="w-4 h-4" /> Ẩn</> : <><Eye className="w-4 h-4" /> Hiện lại</>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {result && !error && <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages} onPageChange={setPage} onSizeChange={setSize} />}
      </div>
    </div>
  );
};

export default Reviews;
