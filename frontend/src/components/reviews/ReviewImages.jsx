import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { assetUrl } from '../../services/apiClient';

/** Full-size view of review images: arrows / ← → to browse, Esc or a click outside to close. */
export const ImageLightbox = ({ images, index, onClose, onIndexChange }) => {
  const count = images.length;
  const go = useCallback((step) => onIndexChange((index + step + count) % count), [index, count, onIndexChange]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight' && count > 1) go(1);
      if (event.key === 'ArrowLeft' && count > 1) go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, go, count]);

  const image = images[index];
  if (!image) return null;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Xem ảnh đánh giá" onClick={onClose}
      className="fixed inset-0 z-[100] bg-black/85 flex items-center justify-center p-4">
      <button type="button" onClick={onClose} aria-label="Đóng"
        className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"><X className="w-6 h-6" /></button>
      {count > 1 && (
        <button type="button" onClick={(event) => { event.stopPropagation(); go(-1); }} aria-label="Ảnh trước"
          className="absolute left-3 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"><ChevronLeft className="w-7 h-7" /></button>
      )}
      <img src={assetUrl(image.url)} alt={`Ảnh đánh giá ${index + 1}`} onClick={(event) => event.stopPropagation()}
        className="max-h-[85vh] max-w-full rounded-lg object-contain shadow-2xl" />
      {count > 1 && (
        <button type="button" onClick={(event) => { event.stopPropagation(); go(1); }} aria-label="Ảnh sau"
          className="absolute right-3 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"><ChevronRight className="w-7 h-7" /></button>
      )}
      <span className="absolute bottom-4 text-sm text-white/80">{index + 1} / {count}</span>
    </div>,
    document.body,
  );
};

/**
 * Thumbnails of a review's images; a click opens the full-size view.
 * renderBadge(image) adds something over a thumbnail (e.g. "Đã ẩn"), renderAction(image) a button under it.
 */
const ReviewImages = ({ images, size = 'w-16 h-16', renderBadge, renderAction, className = '' }) => {
  const [open, setOpen] = useState(null);
  if (!images || images.length === 0) return null;
  return (
    <>
      <ul className={`flex flex-wrap gap-2 ${className}`}>
        {images.map((image, index) => (
          <li key={image.imageId ?? image.url} className="flex flex-col items-center gap-1">
            <button type="button" onClick={() => setOpen(index)} aria-label={`Xem ảnh ${index + 1}`}
              className={`relative ${size} rounded-lg overflow-hidden border border-gray-200 bg-gray-50 hover:opacity-90`}>
              <img src={assetUrl(image.url)} alt="" loading="lazy" className={`w-full h-full object-cover ${image.hidden ? 'opacity-40' : ''}`} />
              {renderBadge?.(image)}
            </button>
            {renderAction?.(image)}
          </li>
        ))}
      </ul>
      {open !== null && <ImageLightbox images={images} index={open} onIndexChange={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
};

export default ReviewImages;
