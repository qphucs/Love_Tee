import { forwardRef } from 'react';

export const Card = forwardRef(({
  children,
  hoverable = false,
  padding = 'none', // 'none' | 'sm' (p-4) | 'md' (p-6) | 'lg' (p-8)
  variant = 'default', // 'default' | 'flat' | 'elevated' | 'glass'
  className = '',
  ...props
}, ref) => {
  const paddings = {
    none: '',
    sm: 'p-4',
    md: 'p-6',
    lg: 'p-8',
  };

  const variants = {
    default: 'bg-white border border-warm-200/80 shadow-xs',
    flat: 'bg-warm-50/70 border border-warm-200/60',
    elevated: 'bg-white border border-warm-200/60 shadow-md',
    glass: 'bg-white/80 backdrop-blur-md border border-white/60 shadow-sm',
  };

  return (
    <div
      ref={ref}
      className={`
        rounded-[20px] transition-all duration-200 ease-out overflow-hidden
        ${variants[variant] || variants.default}
        ${hoverable ? 'hover:-translate-y-1 hover:shadow-md cursor-pointer' : ''}
        ${paddings[padding] || ''}
        ${className}
      `}
      {...props}
    >
      {children}
    </div>
  );
});

Card.displayName = 'Card';

export const CardHeader = ({ children, className = '', ...props }) => (
  <div className={`p-5 sm:p-6 pb-3 sm:pb-4 border-b border-warm-100 flex flex-col gap-1.5 ${className}`} {...props}>
    {children}
  </div>
);

export const CardTitle = ({ children, className = '', as: Component = 'h3', ...props }) => (
  <Component className={`text-base sm:text-lg font-semibold text-warm-900 leading-snug tracking-tight ${className}`} {...props}>
    {children}
  </Component>
);

export const CardDescription = ({ children, className = '', ...props }) => (
  <p className={`text-xs sm:text-sm text-warm-500 leading-normal ${className}`} {...props}>
    {children}
  </p>
);

export const CardContent = ({ children, className = '', ...props }) => (
  <div className={`p-5 sm:p-6 ${className}`} {...props}>
    {children}
  </div>
);

export const CardFooter = ({ children, className = '', ...props }) => (
  <div className={`p-4 sm:p-6 pt-3 sm:pt-4 border-t border-warm-100 flex items-center justify-between gap-3 bg-warm-50/40 ${className}`} {...props}>
    {children}
  </div>
);

export default Card;
