import { forwardRef, useEffect, useId, useRef } from 'react';
import { Check, Minus } from 'lucide-react';

export const Checkbox = forwardRef(({
  label,
  description,
  checked = false,
  indeterminate = false,
  disabled = false,
  onChange,
  className = '',
  id: customId,
  ...props
}, ref) => {
  const generatedId = useId();
  const id = customId || generatedId;
  const innerRef = useRef(null);

  useEffect(() => {
    const el = ref?.current || innerRef.current;
    if (el) {
      el.indeterminate = Boolean(indeterminate);
    }
  }, [ref, indeterminate]);

  return (
    <label
      htmlFor={id}
      className={`inline-flex items-start gap-2.5 cursor-pointer select-none ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}
    >
      <div className="relative flex items-center justify-center mt-0.5">
        <input
          ref={ref || innerRef}
          type="checkbox"
          id={id}
          checked={checked}
          disabled={disabled}
          onChange={onChange}
          className="peer sr-only"
          {...props}
        />
        <div
          className={`
            w-4 h-4 rounded-[4px] border transition-all duration-150 ease-out flex items-center justify-center
            peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500/20 peer-focus-visible:border-primary-500
            ${checked || indeterminate
              ? 'bg-primary-600 border-primary-600 text-white shadow-xs'
              : 'bg-white border-warm-300 hover:border-warm-400'
            }
          `}
        >
          {indeterminate ? (
            <Minus className="w-3 h-3 stroke-[3]" />
          ) : checked ? (
            <Check className="w-3 h-3 stroke-[3]" />
          ) : null}
        </div>
      </div>

      {(label || description) && (
        <div className="text-sm">
          {label && <span className="font-medium text-warm-900 block leading-tight">{label}</span>}
          {description && <p className="text-xs text-warm-500 mt-0.5 leading-normal">{description}</p>}
        </div>
      )}
    </label>
  );
});

Checkbox.displayName = 'Checkbox';

export default Checkbox;
