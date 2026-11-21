import { useEffect, useRef, useState } from 'react';
import { Download, ImageOff, Loader2 } from 'lucide-react';
import { Modal } from '../ui';
import { formatFileSize } from '../../utils/customInquiry';

/**
 * Loads one private image with the login token and keeps it as an object URL (released on unmount).
 * A format the browser cannot draw (HEIC outside Safari) still downloads.
 */
const usePrivateImage = (load) => {
  const [state, setState] = useState({ url: null, loading: true, failed: false });
  // loaded once: the loader is recreated on every render, the image only changes with the component key
  const loadRef = useRef(load);
  useEffect(() => {
    let objectUrl = null;
    let cancelled = false;
    loadRef.current()
      .then(({ blob }) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setState({ url: objectUrl, loading: false, failed: false });
      })
      .catch(() => !cancelled && setState({ url: null, loading: false, failed: true }));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, []);
  return state;
};

const fileName = (code, index, contentType) => `${code}-anh-${index + 1}.${(contentType || 'image/jpeg').split('/')[1].replace('jpeg', 'jpg')}`;

const Thumb = ({ image, index, code, load, onOpen }) => {
  const { url, loading, failed } = usePrivateImage(load);
  const [undrawable, setUndrawable] = useState(false);
  const box = 'relative aspect-square rounded-[12px] overflow-hidden bg-warm-100 flex items-center justify-center';

  if (loading) return <div className={box}><Loader2 className="w-5 h-5 animate-spin text-warm-400" /></div>;
  if (failed) return <div className={`${box} text-warm-400`} title="Không tải được ảnh"><ImageOff className="w-5 h-5" /></div>;
  if (undrawable) {
    return (
      <a href={url} download={fileName(code, index, image.contentType)} className={`${box} flex-col gap-1 text-xs text-warm-600 hover:bg-warm-200`}>
        <Download className="w-5 h-5" /> Tải ảnh {index + 1}
        <span className="text-[11px] text-warm-400">{image.contentType === 'image/heic' ? 'HEIC' : ''} · {formatFileSize(image.fileSize)}</span>
      </a>
    );
  }
  return (
    <button type="button" onClick={() => onOpen({ url, index, image })} className={`${box} group`} aria-label={`Xem ảnh ${index + 1}`}>
      <img src={url} alt={`Ảnh tham khảo ${index + 1}`} onError={() => setUndrawable(true)}
        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105" />
    </button>
  );
};

/** Grid of the reference images of an inquiry, with a large view and download. */
const InquiryImages = ({ inquiry, loadImage, columns = 'grid-cols-3 sm:grid-cols-4' }) => {
  const [open, setOpen] = useState(null);
  if (!inquiry.images?.length) return <p className="text-sm text-warm-500">Không có ảnh tham khảo.</p>;

  return (
    <>
      <div className={`grid ${columns} gap-2`}>
        {inquiry.images.map((image, index) => (
          <Thumb key={image.imageId} image={image} index={index} code={inquiry.inquiryCode}
            load={() => loadImage(inquiry.inquiryId, image.imageId)} onOpen={setOpen} />
        ))}
      </div>
      <Modal open={Boolean(open)} size="xl" onClose={() => setOpen(null)}
        title={open ? `Ảnh ${open.index + 1}/${inquiry.images.length} · ${inquiry.inquiryCode}` : ''}
        footer={open && (
          <a href={open.url} download={fileName(inquiry.inquiryCode, open.index, open.image.contentType)}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-[14px] bg-warm-100 text-sm font-semibold hover:bg-warm-200">
            <Download className="w-4 h-4" /> Tải ảnh gốc ({formatFileSize(open.image.fileSize)})
          </a>
        )}>
        {open && <img src={open.url} alt={`Ảnh tham khảo ${open.index + 1}`} className="w-full max-h-[70vh] object-contain rounded-[12px]" />}
      </Modal>
    </>
  );
};

export default InquiryImages;
