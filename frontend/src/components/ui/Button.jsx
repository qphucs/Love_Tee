import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary: 'bg-primary-600 text-white shadow-xs hover:bg-primary-700 active:bg-primary-800 border border-transparent focus-visible:ring-primary-500/30',
  secondary: 'bg-warm-100 text-warm-900 hover:bg-warm-200 active:bg-warm-300 border border-transparent focus-visible:ring-warm-400/30',
  outline: 'bg-white text-warm-800 border border-warm-200 hover:bg-warm-50 hover:border-warm-300 active:bg-warm-100 focus-visible:ring-primary-500/30 shadow-xs',
  ghost: 'bg-transparent text-warm-700 hover:bg-warm-100/70 hover:text-warm-900 active:bg-warm-200/60 border border-transparent focus-visible:ring-primary-500/30',
  danger: 'bg-danger-600 text-white shadow-xs hover:bg-danger-700 active:bg-danger-800 border border-transparent focus-visible:ring-danger-500/30',
  'danger-outline': 'bg-white text-danger-600 border border-danger-200 hover:bg-danger-50 active:bg-danger-100 focus-visible:ring-danger-500/30',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-[8px]',
  md: 'h-10 px-4 text-sm gap-2 rounded-[12px]',
  lg: 'h-12 px-6 text-base gap-2.5 rounded-[12px]',
};

export const Button = forwardRef(({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  disabled = false,
  loading = false,
  icon: IconLeft,
  iconRight: IconRight,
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
      className={`
        relative inline-flex items-center justify-center font-medium select-none
        transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2
        active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none disabled:active:scale-100
        ${VARIANTS[variant] || VARIANTS.primary}
        ${SIZES[size] || SIZES.md}
        ${className}
      `}
      {...props}
    >
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center bg-inherit rounded-[inherit]">
          <Loader2 className="w-4 h-4 animate-spin text-current" />
        </span>
      )}
      <span className={`inline-flex items-center gap-[inherit] ${loading ? 'invisible' : 'visible'}`}>
        {IconLeft && <IconLeft className="w-4 h-4 shrink-0" aria-hidden="true" />}
        {children}
        {IconRight && <IconRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
      </span>
    </button>
  );
});

Button.displayName = 'Button';

export default Button;
