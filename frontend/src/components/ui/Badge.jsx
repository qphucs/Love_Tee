import { forwardRef } from 'react';

const VARIANTS = {
  primary: 'bg-primary-50 text-primary-700 border-primary-200/60',
  secondary: 'bg-warm-100 text-warm-700 border-warm-200/60',
  neutral: 'bg-neutral-100 text-neutral-700 border-neutral-200/80',
  success: 'bg-success-50 text-success-700 border-success-200/70',
  warning: 'bg-warning-50 text-warning-800 border-warning-200/80',
  danger: 'bg-danger-50 text-danger-700 border-danger-200/70',
  info: 'bg-info-50 text-info-700 border-info-200/70',
  // Solid variants for high-contrast counters
  'solid-primary': 'bg-primary-600 text-white border-transparent',
  'solid-neutral': 'bg-neutral-800 text-white border-transparent',
};

const SIZES = {
  sm: 'px-2 py-0.5 text-[11px] font-medium leading-none',
  md: 'px-2.5 py-1 text-xs font-medium leading-none',
  lg: 'px-3 py-1.5 text-sm font-medium leading-none',
};

export const Badge = forwardRef(({
  children,
  variant = 'neutral',
  size = 'md',
  rounded = 'full', // 'full' | 'sm' (8px) | 'md' (12px)
  dot = false,
  dotColor,
  className = '',
  ...props
}, ref) => {
  const roundedClasses = {
    full: 'rounded-full',
    sm: 'rounded-[6px]',
    md: 'rounded-[8px]',
  };

  const dotColors = {
    primary: 'bg-primary-500',
    secondary: 'bg-warm-500',
    neutral: 'bg-neutral-500',
    success: 'bg-success-500',
    warning: 'bg-warning-500',
    danger: 'bg-danger-500',
    info: 'bg-info-500',
  };

  return (
    <span
      ref={ref}
      className={`
        inline-flex items-center gap-1.5 border shrink-0 select-none
        ${VARIANTS[variant] || VARIANTS.neutral}
        ${SIZES[size] || SIZES.md}
        ${roundedClasses[rounded] || roundedClasses.full}
        ${className}
      `}
      {...props}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor || dotColors[variant] || 'bg-current'}`}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
});

Badge.displayName = 'Badge';

/** Pre-configured status mappings for consistent display across all views */
export const StatusBadge = ({ type, status, label, ...props }) => {
  // Domain maps
  const INVOICE_STATUS = {
    pending: { variant: 'warning', label: 'Chờ xử lý', dot: true },
    confirmed: { variant: 'info', label: 'Đã xác nhận', dot: true },
    shipping: { variant: 'info', label: 'Đang giao hàng', dot: true },
    completed: { variant: 'success', label: 'Hoàn thành', dot: true },
    cancelled: { variant: 'danger', label: 'Đã hủy', dot: true },
  };

  const STOCK_STATUS = {
    in_stock: { variant: 'success', label: 'Còn hàng', dot: true },
    low_stock: { variant: 'warning', label: 'Sắp hết hàng', dot: true },
    out_of_stock: { variant: 'danger', label: 'Hết hàng', dot: true },
  };

  const VOUCHER_STATUS = {
    active: { variant: 'success', label: 'Đang áp dụng', dot: true },
    inactive: { variant: 'neutral', label: 'Tạm ngưng', dot: true },
    expired: { variant: 'danger', label: 'Hết hạn', dot: true },
  };

  const SHIFT_STATUS = {
    open: { variant: 'success', label: 'Đang mở', dot: true },
    closed: { variant: 'neutral', label: 'Đã đóng ca', dot: true },
  };

  const COUPLE_STATUS = {
    pending: { variant: 'warning', label: 'Đang mời', dot: true },
    active: { variant: 'primary', label: 'Đã ghép đôi', dot: true },
    declined: { variant: 'danger', label: 'Từ chối', dot: true },
    cancelled: { variant: 'neutral', label: 'Đã hủy', dot: true },
    expired: { variant: 'neutral', label: 'Hết hạn', dot: true },
  };

  let config = { variant: 'neutral', label: status, dot: false };
  if (type === 'invoice' && INVOICE_STATUS[status]) config = INVOICE_STATUS[status];
  else if (type === 'stock' && STOCK_STATUS[status]) config = STOCK_STATUS[status];
  else if (type === 'voucher' && VOUCHER_STATUS[status]) config = VOUCHER_STATUS[status];
  else if (type === 'shift' && SHIFT_STATUS[status]) config = SHIFT_STATUS[status];
  else if (type === 'couple' && COUPLE_STATUS[status]) config = COUPLE_STATUS[status];

  return (
    <Badge variant={config.variant} dot={config.dot} {...props}>
      {label || config.label}
    </Badge>
  );
};

export default Badge;
