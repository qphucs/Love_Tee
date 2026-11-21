import { useState } from 'react';
import { assetUrl } from '../../services/apiClient';

/**
 * Product picture at the counter. No picture, or one that does not load (a link that is not an image file), shows a
 * soft tile with the initials of the product instead of a broken image, so the screen stays clean.
 */
const ProductThumb = ({ url, name, className = '' }) => {
  const [failed, setFailed] = useState(false);
  const src = url && !failed ? assetUrl(url) : null;
  const initials = (name || '?').trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();
  return (
    <div className={`rounded-xl bg-pinky-50 overflow-hidden flex items-center justify-center ${className}`}>
      {src
        ? <img src={src} alt="" className="w-full h-full object-cover" loading="lazy" onError={() => setFailed(true)} />
        : <span className="text-primary-300 font-bold text-lg select-none" aria-hidden="true">{initials}</span>}
    </div>
  );
};

export default ProductThumb;
