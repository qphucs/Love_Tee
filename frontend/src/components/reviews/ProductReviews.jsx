import { useEffect, useState } from 'react';
import { Image as ImageIcon, MessageSquareText } from 'lucide-react';
import { reviewApi } from '../../services/reviewApi';
import { formatDate } from '../../utils/formatDate';
import { Stars } from './Stars';
import ReviewImages from './ReviewImages';

const PAGE_SIZE = 5;

/**
 * "Đánh giá sản phẩm" at the bottom of the product page: average, count per star (a bar each, click = filter) and
 * the reviews, newest first. Only customers who bought the product can write one (from "Đơn của tôi").
 */
const ProductReviews = ({ productId }) => {
  const [summary, setSummary] = useState(null);
  const [rating, setRating] = useState(null); // star filter
  const [withImages, setWithImages] = useState(false); // only reviews with images
  const [page, setPage] = useState(0);
  const [list, setList] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    reviewApi.getSummary(productId, { signal: controller.signal }).then(setSummary).catch(() => {});
    return () => controller.abort();
  }, [productId]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    reviewApi.getReviews(productId, { rating: rating ?? undefined, withImages: withImages || undefined, page, size: PAGE_SIZE }, { signal: controller.signal })
      .then((result) => { setList(result); setLoading(false); })
      .catch((err) => { if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') setLoading(false); });
    return () => controller.abort();
  }, [productId, rating, withImages, page]);

  const count = summary?.count ?? 0;
  const items = list?.items || [];
  const chooseStar = (star) => { setRating((current) => (current === star ? null : star)); setPage(0); };

  return (
    <section className="container-page pb-16" aria-labelledby="product-reviews">
      <div className="border-t border-warm-200 pt-12">
      <span className="eyebrow text-primary-600">Khách hàng nói gì</span>
      <h2 id="product-reviews" className="heading-xl mt-3 text-ink inline-flex items-center gap-3">
        <MessageSquareText className="hidden" aria-hidden="true" /> Đánh giá sản phẩm
      </h2>

      {count === 0 ? (
        <p className="mt-3 text-sm text-warm-500">
          Chưa có đánh giá nào. Khách đã mua sản phẩm có thể đánh giá trong mục <span className="font-medium">Đơn của tôi</span> khi đơn hoàn thành.
        </p>
      ) : (
        <div className="mt-4 grid gap-6 md:grid-cols-[220px_1fr]">
          <div>
            <p className="text-4xl font-bold text-warm-900">{Number(summary.average).toLocaleString('vi-VN', { minimumFractionDigits: 1 })}<span className="text-base font-medium text-warm-400"> / 5</span></p>
            <Stars value={Number(summary.average)} size={18} className="mt-1" />
            <p className="mt-1 text-sm text-warm-500">{count} đánh giá</p>
            <div className="mt-4 space-y-1.5">
              {[5, 4, 3, 2, 1].map((star) => {
                const n = Number(summary.byStar?.[star] || 0);
                const active = rating === star;
                return (
                  <button key={star} type="button" onClick={() => chooseStar(star)} disabled={n === 0 && !active}
                    aria-pressed={active} aria-label={`Lọc ${star} sao (${n})`}
                    className={`w-full flex items-center gap-2 text-xs rounded-lg px-1.5 py-1 disabled:opacity-50 ${active ? 'bg-amber-50 ring-1 ring-amber-300' : 'hover:bg-warm-50'}`}>
                    <span className="w-8 text-left text-warm-600">{star} ★</span>
                    <span className="flex-1 h-2 rounded-full bg-warm-100 overflow-hidden">
                      <span className="block h-full bg-amber-400" style={{ width: `${count ? (n / count) * 100 : 0}%` }} />
                    </span>
                    <span className="w-6 text-right text-warm-500">{n}</span>
                  </button>
                );
              })}
            </div>
            {summary.withImages > 0 && (
              <button type="button" onClick={() => { setWithImages((current) => !current); setPage(0); }} aria-pressed={withImages}
                className={`mt-3 w-full inline-flex items-center gap-2 text-xs rounded-lg px-2 py-1.5 border ${withImages ? 'bg-amber-50 border-amber-300 text-amber-800' : 'border-warm-200 text-warm-600 hover:bg-warm-50'}`}>
                <ImageIcon className="w-3.5 h-3.5" /> Có hình ảnh ({summary.withImages})
              </button>
            )}
            {(rating || withImages) && (
              <button type="button" onClick={() => { setRating(null); setWithImages(false); setPage(0); }} className="mt-2 text-xs font-medium text-primary-600 hover:underline">
                Xem tất cả đánh giá
              </button>
            )}
          </div>

          <div className={loading ? 'opacity-60' : ''}>
            {items.length === 0 ? (
              <p className="text-sm text-warm-500">Không có đánh giá {[rating && `${rating} sao`, withImages && 'có hình ảnh'].filter(Boolean).join(', ')}.</p>
            ) : (
              <ul className="divide-y divide-warm-100">
                {items.map((review) => (
                  <li key={review.reviewId} className="py-4 first:pt-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-semibold text-sm text-warm-900">{review.reviewerName}</span>
                      <Stars value={review.rating} size={14} />
                      <span className="text-xs text-warm-400">{formatDate(review.createdAt)}{review.edited && ' · Đã chỉnh sửa'}</span>
                    </div>
                    {review.bought && <p className="mt-1 text-xs text-emerald-700">✓ Đã mua: {review.bought}</p>}
                    {review.comment && <p className="mt-2 text-sm text-warm-700 whitespace-pre-line break-words">{review.comment}</p>}
                    <ReviewImages images={review.images} size="w-20 h-20" className="mt-3" />
                  </li>
                ))}
              </ul>
            )}
            {list && list.totalPages > 1 && (
              <div className="mt-3 flex items-center justify-end gap-2 text-sm">
                <button type="button" onClick={() => setPage((p) => p - 1)} disabled={page === 0}
                  className="px-3 py-1.5 rounded-lg border border-warm-200 disabled:opacity-40">Trước</button>
                <span className="text-warm-500">{page + 1} / {list.totalPages}</span>
                <button type="button" onClick={() => setPage((p) => p + 1)} disabled={page + 1 >= list.totalPages}
                  className="px-3 py-1.5 rounded-lg border border-warm-200 disabled:opacity-40">Sau</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
    </section>
  );
};

export default ProductReviews;
