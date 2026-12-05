import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary: 'bg-btn text-btn-fg font-semibold border border-transparent hover:bg-btn-hover focus-visible:ring-primary-500/40',
  secondary: 'bg-cream text-ink font-semibold border border-transparent hover:bg-warm-200 focus-visible:ring-primary-500/30',
  outline: 'bg-white text-ink font-semibold border border-warm-300 hover:border-primary-600 hover:text-primary-700 focus-visible:ring-primary-500/30',
  ghost: 'bg-transparent text-warm-700 border border-transparent hover:bg-warm-100 hover:text-ink focus-visible:ring-primary-500/30',
  danger: 'bg-danger-600 text-white border border-transparent hover:bg-danger-700 focus-visible:ring-danger-500/30',
  'danger-outline': 'bg-white text-danger-600 border border-danger-200 hover:bg-danger-50 focus-visible:ring-danger-500/30',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-md',
  md: 'h-10 px-4 text-sm gap-2 rounded-lg',
  lg: 'h-12 px-6 text-base gap-2.5 rounded-lg',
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
        relative inline-flex items-center justify-center whitespace-nowrap font-medium select-none
        transition-colors focus-visible:outline-none focus-visible:ring-2
        disabled:opacity-50 disabled:pointer-events-none disabled:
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
