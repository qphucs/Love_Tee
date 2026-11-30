import { useState } from 'react';
import { Star } from 'lucide-react';

/** Read-only stars: value 0..5 (a half star is shown as full from .5). */
export const Stars = ({ value = 0, size = 16, className = '' }) => (
  <span className={`inline-flex items-center gap-0.5 ${className}`} role="img" aria-label={`${value} trên 5 sao`}>
    {[1, 2, 3, 4, 5].map((star) => (
      <Star key={star} style={{ width: size, height: size }}
        className={star <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'fill-gray-100 text-gray-300'} />
    ))}
  </span>
);

const LABELS = { 1: 'Rất tệ', 2: 'Tệ', 3: 'Tạm được', 4: 'Hài lòng', 5: 'Rất hài lòng' };

/** Star picker (1..5) for the review form; keyboard: the 5 buttons are radio-like. */
export const StarPicker = ({ value, onChange, size = 32 }) => {
  const [hover, setHover] = useState(0);
  const shown = hover || value || 0;
  return (
    <div className="flex items-center gap-3">
      <div className="flex gap-1" role="radiogroup" aria-label="Số sao" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((star) => (
          <button key={star} type="button" role="radio" aria-checked={value === star} aria-label={`${star} sao: ${LABELS[star]}`}
            onMouseEnter={() => setHover(star)} onClick={() => onChange(star)}
            className="p-0.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
            <Star style={{ width: size, height: size }}
              className={star <= shown ? 'fill-amber-400 text-amber-400' : 'fill-gray-100 text-gray-300'} />
          </button>
        ))}
      </div>
      {shown > 0 && <span className="text-sm font-medium text-amber-700">{LABELS[shown]}</span>}
    </div>
  );
};

export default Stars;
