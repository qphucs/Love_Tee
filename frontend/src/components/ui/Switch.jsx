import { forwardRef, useId } from 'react';
import { motion } from 'framer-motion';

export const Switch = forwardRef(({
  label,
  description,
  checked = false,
  disabled = false,
  onChange,
  size = 'md',
  className = '',
  id: customId,
  ...props
}, ref) => {
  const generatedId = useId();
  const id = customId || generatedId;

  const handleToggle = () => {
    if (disabled) return;
    onChange?.(!checked);
  };

  const dimensions = {
    sm: { track: 'w-8 h-4.5 p-0.5', thumb: 'w-3.5 h-3.5', travel: 14 },
    md: { track: 'w-10 h-6 p-0.5', thumb: 'w-5 h-5', travel: 16 },
  };

  const currentDim = dimensions[size] || dimensions.md;

  return (
    <div className={`inline-flex items-start gap-3 select-none ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${className}`}>
      <button
        ref={ref}
        type="button"
        role="switch"
        id={id}
        aria-checked={checked}
        disabled={disabled}
        onClick={handleToggle}
        className={`
          relative inline-flex items-center shrink-0 rounded-full transition-colors duration-200 ease-out outline-none
          focus-visible:ring-2 focus-visible:ring-primary-500/30 focus-visible:ring-offset-2
          ${checked ? 'bg-primary-600' : 'bg-warm-300 hover:bg-warm-400'}
          ${currentDim.track}
        `}
        {...props}
      >
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
          animate={{ x: checked ? currentDim.travel : 0 }}
          className={`
            pointer-events-none block rounded-full bg-white shadow-xs
            ${currentDim.thumb}
          `}
        />
      </button>

      {(label || description) && (
        <div onClick={handleToggle} className="text-sm">
          {label && <span className="font-medium text-warm-900 block leading-tight">{label}</span>}
          {description && <p className="text-xs text-warm-500 mt-0.5 leading-normal">{description}</p>}
        </div>
      )}
    </div>
  );
});

Switch.displayName = 'Switch';

export default Switch;
