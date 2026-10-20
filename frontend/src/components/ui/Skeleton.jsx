export const Skeleton = ({
  variant = 'rect', // 'text' | 'circle' | 'rect'
  width,
  height,
  rounded = 'md', // 'sm' | 'md' | 'lg' | 'full'
  className = '',
  lines = 1,
  style = {},
  ...props
}) => {
  const roundings = {
    none: 'rounded-none',
    sm: 'rounded-[6px]',
    md: 'rounded-[10px]',
    lg: 'rounded-[16px]',
    full: 'rounded-full',
  };

  if (variant === 'circle') {
    const size = width || height || '40px';
    return (
      <div
        className={`bg-warm-200/70 animate-shimmer rounded-full shrink-0 ${className}`}
        style={{ width: size, height: size, ...style }}
        {...props}
      />
    );
  }

  if (variant === 'text') {
    return (
      <div className={`space-y-2 ${className}`}>
        {Array.from({ length: lines }).map((_, i) => (
          <div
            key={i}
            className={`bg-warm-200/70 animate-shimmer rounded-[4px] h-3.5 ${
              i === lines - 1 && lines > 1 ? 'w-3/4' : 'w-full'
            }`}
            style={i === 0 && width ? { width, ...style } : style}
            {...props}
          />
        ))}
      </div>
    );
  }

  // 'rect' default
  return (
    <div
      className={`bg-warm-200/70 animate-shimmer ${roundings[rounded] || roundings.md} ${className}`}
      style={{
        width: width || '100%',
        height: height || '100%',
        ...style,
      }}
      {...props}
    />
  );
};

export const SkeletonCard = ({ className = '' }) => (
  <div className={`bg-white rounded-[20px] border border-warm-200/80 p-5 space-y-4 shadow-xs ${className}`}>
    <Skeleton variant="rect" height="180px" rounded="lg" />
    <Skeleton variant="text" lines={2} />
    <div className="flex items-center justify-between pt-2">
      <Skeleton variant="rect" width="80px" height="24px" rounded="sm" />
      <Skeleton variant="rect" width="100px" height="36px" rounded="md" />
    </div>
  </div>
);

export const SkeletonTableRow = ({ columns = 5 }) => (
  <tr>
    {Array.from({ length: columns }).map((_, i) => (
      <td key={i} className="py-4 px-4">
        <Skeleton variant="text" width={i === 0 ? '60%' : i === columns - 1 ? '40%' : '80%'} />
      </td>
    ))}
  </tr>
);

export default Skeleton;
