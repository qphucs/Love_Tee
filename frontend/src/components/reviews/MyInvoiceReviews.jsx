import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImagePlus, Star, X } from 'lucide-react';
import Modal from '../ui/Modal';
import { reviewApi } from '../../services/reviewApi';
import { assetUrl } from '../../services/apiClient';
import useToast from '../../hooks/useToast';
import { formatDate } from '../../utils/formatDate';
import { Stars, StarPicker } from './Stars';
import ReviewImages from './ReviewImages';

const MAX_IMAGES = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * The form of one review (new or changed): stars required, comment optional (1000 characters), up to 5 images
 * (JPG / PNG / WEBP, 5MB each, the images sent before included).
 */
const ReviewModal = ({ invoiceId, item, onClose, onSaved }) => {
  const [rating, setRating] = useState(item.rating || 0);
  const [comment, setComment] = useState(item.comment || '');
  const [kept, setKept] = useState(item.images || []); // images sent before and not removed
  const [files, setFiles] = useState([]); // new images
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef(null);
  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);
  const total = kept.length + files.length;

  const pick = (event) => {
    const chosen = Array.from(event.target.files || []);
    event.target.value = '';
    const problems = [];
    const ok = chosen.filter((file) => {
      if (!TYPES.includes(file.type)) { problems.push(`${file.name}: chỉ nhận ảnh JPG, PNG hoặc WEBP`); return false; }
      if (file.size > MAX_BYTES) { problems.push(`${file.name}: ảnh vượt quá 5MB`); return false; }
      return true;
    });
    const room = MAX_IMAGES - total;
    if (ok.length > room) problems.push(`Mỗi đánh giá tối đa ${MAX_IMAGES} ảnh, đã bỏ bớt ${ok.length - Math.max(room, 0)} ảnh.`);
    setFiles((current) => [...current, ...ok.slice(0, Math.max(room, 0))]);
    setError(problems.join(' '));
  };

  const save = async () => {
    if (!rating) {
      setError('Chọn số sao cho sản phẩm nhé.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const keptIds = new Set(kept.map((image) => image.imageId));
      const removeImageIds = (item.images || []).filter((image) => !keptIds.has(image.imageId)).map((image) => image.imageId);
      onSaved(await reviewApi.saveReview(invoiceId, item.productId, { rating, comment: comment.trim() || null, files, removeImageIds }));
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
        <div>
          <p className="text-gray-600">Hình ảnh (không bắt buộc) · {total}/{MAX_IMAGES}</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {kept.map((image) => (
              <li key={image.imageId} className="relative w-20 h-20 rounded-lg overflow-hidden border border-gray-200">
                <img src={assetUrl(image.url)} alt="" className={`w-full h-full object-cover ${image.hidden ? 'opacity-40' : ''}`} />
                {image.hidden && <span className="absolute bottom-0 inset-x-0 bg-amber-600/90 text-white text-[10px] text-center">Shop đã ẩn</span>}
                <button type="button" onClick={() => setKept((current) => current.filter((x) => x.imageId !== image.imageId))}
                  aria-label="Gỡ ảnh" className="absolute top-1 right-1 p-0.5 rounded-full bg-black/60 text-white"><X className="w-3.5 h-3.5" /></button>
              </li>
            ))}
            {files.map((file, index) => (
              <li key={previews[index]} className="relative w-20 h-20 rounded-lg overflow-hidden border border-primary-200">
                <img src={previews[index]} alt={file.name} className="w-full h-full object-cover" />
                <button type="button" onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                  aria-label="Bỏ ảnh" className="absolute top-1 right-1 p-0.5 rounded-full bg-black/60 text-white"><X className="w-3.5 h-3.5" /></button>
              </li>
            ))}
            {total < MAX_IMAGES && (
              <li>
                <button type="button" onClick={() => input.current?.click()}
                  className="w-20 h-20 rounded-lg border-2 border-dashed border-gray-300 text-gray-500 hover:border-primary-400 hover:text-primary-600 flex flex-col items-center justify-center gap-1 text-[11px]">
                  <ImagePlus className="w-5 h-5" /> Thêm ảnh
                </button>
              </li>
            )}
          </ul>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={pick} aria-label="Chọn ảnh đánh giá" />
          <p className="mt-1 text-xs text-gray-400">JPG, PNG hoặc WEBP, tối đa 5MB mỗi ảnh.</p>
        </div>
        {item.editableUntil && <p className="text-xs text-gray-500">Bạn sửa được đánh giá này đến hết {formatDate(item.editableUntil)}.</p>}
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
              <ReviewImages images={item.images} size="w-12 h-12" className="mt-2"
                renderBadge={(image) => image.hidden && <span className="absolute bottom-0 inset-x-0 bg-amber-600/90 text-white text-[9px]">Đã ẩn</span>} />
              {!item.canReview && item.blockedReason && <p className="mt-1 text-[11px] text-gray-500">{item.blockedReason}</p>}
            </div>
            {item.canReview && (
              <button type="button" onClick={() => setEditing(item)}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-sm font-medium ${item.reviewId ? 'border border-gray-200 text-gray-700 hover:bg-gray-50' : 'btn-primary'}`}>
                {item.reviewId ? 'Sửa đánh giá' : 'Đánh giá'}
              </button>
            )}
          </li>
        ))}
      </ul>
      {editing && <ReviewModal invoiceId={invoiceId} item={editing} onClose={() => setEditing(null)} onSaved={saved} />}
    </section>
  );
};

export default MyInvoiceReviews;
