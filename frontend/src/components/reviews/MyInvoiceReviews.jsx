import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import Modal from '../ui/Modal';
import { reviewApi } from '../../services/reviewApi';
import useToast from '../../hooks/useToast';
import { Stars, StarPicker } from './Stars';

/** The form of one review (new or changed): stars required, comment optional (1000 characters). */
const ReviewModal = ({ invoiceId, item, onClose, onSaved }) => {
  const [rating, setRating] = useState(item.rating || 0);
  const [comment, setComment] = useState(item.comment || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (!rating) {
      setError('Chọn số sao cho sản phẩm nhé.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      onSaved(await reviewApi.saveReview(invoiceId, item.productId, rating, comment.trim() || null));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open size="md" title={item.reviewId ? 'Sửa đánh giá' : 'Đánh giá sản phẩm'} onClose={onClose}
      footer={(
        <>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Huỷ</button>
          <button type="button" onClick={save} disabled={busy} className="btn-primary px-4 py-2 text-sm disabled:opacity-50">
            {busy ? 'Đang gửi...' : 'Gửi đánh giá'}
          </button>
        </>
      )}>
      <div className="space-y-4 text-sm">
        <div>
          <p className="font-medium text-gray-900">{item.productName}</p>
          {item.bought && <p className="text-xs text-gray-500">Đã mua: {item.bought}</p>}
        </div>
        <StarPicker value={rating} onChange={(value) => { setRating(value); setError(''); }} />
        <label className="block">
          <span className="text-gray-600">Nhận xét (không bắt buộc)</span>
          <textarea value={comment} onChange={(event) => setComment(event.target.value)} rows={4} maxLength={1000}
            className="mt-1 w-full input-field" placeholder="Chất vải, form áo, màu sắc, giao hàng... thế nào?" />
          <span className="block text-right text-xs text-gray-400">{comment.length}/1000</span>
        </label>
        {item.hidden && <p className="text-xs text-amber-700">Đánh giá này đang bị shop ẩn khỏi trang sản phẩm.</p>}
        {error && <p className="text-red-600">{error}</p>}
      </div>
    </Modal>
  );
};

/**
 * "Đánh giá sản phẩm" of a completed order (/me/orders/:id): each product with my stars, or a button to review it.
 */
const MyInvoiceReviews = ({ invoiceId }) => {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null);

  const load = useCallback(() => reviewApi.getMyInvoiceReviews(invoiceId).then(setItems).catch(() => setItems([])), [invoiceId]);
  useEffect(() => { load(); }, [load]);

  // every product of the order stays listed: reviewed ones show my stars and can be changed
  if (!items || items.length === 0) return null;

  const saved = (item) => {
    setItems((current) => current.map((row) => (row.productId === item.productId ? item : row)));
    setEditing(null);
    toast.success('Cảm ơn bạn đã đánh giá!');
  };

  return (
    <section className="bg-white rounded-3xl border border-gray-100 p-6">
      <h2 className="font-semibold text-gray-900 mb-1 inline-flex items-center gap-2"><Star className="w-4 h-4 text-amber-500" /> Đánh giá sản phẩm</h2>
      <p className="text-xs text-gray-500 mb-3">Đánh giá giúp các cặp đôi khác chọn áo dễ hơn.</p>
      <ul className="divide-y divide-gray-100">
        {items.map((item) => (
          <li key={item.productId} className="py-3 flex items-center justify-between gap-4 text-sm">
            <div className="min-w-0">
              <Link to={`/products/${item.productId}`} className="font-medium text-gray-900 hover:text-primary-600">{item.productName}</Link>
              {item.reviewId ? (
                <div className="mt-0.5 flex items-center gap-2">
                  <Stars value={item.rating} size={14} />
                  {item.hidden && <span className="text-[11px] text-amber-700">Shop đã ẩn</span>}
                </div>
              ) : (
                <p className="mt-0.5 text-xs text-gray-500">
                  <span className="font-medium text-amber-700">Chưa đánh giá</span>{item.bought && ` · Đã mua: ${item.bought}`}
                </p>
              )}
              {item.comment && <p className="mt-1 text-xs text-gray-600 line-clamp-2">{item.comment}</p>}
            </div>
            <button type="button" onClick={() => setEditing(item)}
              className={`shrink-0 px-3 py-1.5 rounded-xl text-sm font-medium ${item.reviewId ? 'border border-gray-200 text-gray-700 hover:bg-gray-50' : 'btn-primary'}`}>
              {item.reviewId ? 'Sửa đánh giá' : 'Đánh giá'}
            </button>
          </li>
        ))}
      </ul>
      {editing && <ReviewModal invoiceId={invoiceId} item={editing} onClose={() => setEditing(null)} onSaved={saved} />}
    </section>
  );
};

export default MyInvoiceReviews;
