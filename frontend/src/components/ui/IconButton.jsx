import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary: 'bg-primary-600 text-white hover:bg-primary-700 active:bg-primary-800 shadow-xs focus-visible:ring-primary-500/30',
  secondary: 'bg-warm-100 text-warm-800 hover:bg-warm-200 active:bg-warm-300 focus-visible:ring-warm-400/30',
  outline: 'bg-white text-warm-700 border border-warm-200 hover:bg-warm-50 hover:border-warm-300 active:bg-warm-100 shadow-xs focus-visible:ring-primary-500/30',
  ghost: 'bg-transparent text-warm-600 hover:bg-warm-100/80 hover:text-warm-900 active:bg-warm-200/60 focus-visible:ring-primary-500/30',
  danger: 'bg-danger-50 text-danger-600 hover:bg-danger-100 active:bg-danger-200 hover:text-danger-700 focus-visible:ring-danger-500/30',
};

const SIZES = {
  xs: 'w-7 h-7 rounded-[6px]',
  sm: 'w-8 h-8 rounded-[8px]',
  md: 'w-10 h-10 rounded-[10px]',
  lg: 'w-12 h-12 rounded-[12px]',
};

const ICON_SIZES = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-6 h-6',
};

export const IconButton = forwardRef(({
  icon: Icon,
  variant = 'ghost',
  size = 'md',
  type = 'button',
  disabled = false,
  loading = false,
  ariaLabel,
  title,
  className = '',
  onClick,
  ...props
}, ref) => {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      onClick={isDisabled ? undefined : onClick}
      aria-label={ariaLabel || title}
      title={title || ariaLabel}
      className={`
        relative inline-flex items-center justify-center shrink-0 select-none
        transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2
        active:scale-95 disabled:opacity-50 disabled:pointer-events-none disabled:active:scale-100
        ${VARIANTS[variant] || VARIANTS.ghost}
        ${SIZES[size] || SIZES.md}
        ${className}
      `}
      {...props}
    >
      {loading ? (
        <Loader2 className={`${ICON_SIZES[size]} animate-spin text-current`} />
      ) : (
        Icon && <Icon className={ICON_SIZES[size]} aria-hidden="true" />
      )}
    </button>
  );
});

IconButton.displayName = 'IconButton';

export default IconButton;
