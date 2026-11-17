import { useState } from 'react';

const COLORS = [
  'bg-primary-100 text-primary-700',
  'bg-rose-100 text-rose-700',
  'bg-amber-100 text-amber-800',
  'bg-emerald-100 text-emerald-800',
  'bg-sky-100 text-sky-800',
  'bg-indigo-100 text-indigo-800',
  'bg-purple-100 text-purple-800',
];

function hashColor(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % COLORS.length;
  return COLORS[index];
}

function getInitials(name = '') {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export const Avatar = ({
  src,
  alt = '',
  name = '',
  size = 'md', // 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  status, // 'online' | 'offline' | 'busy'
  className = '',
}) => {
  const [imageError, setImageError] = useState(false);

  const sizes = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-12 h-12 text-base',
    xl: 'w-14 h-14 text-lg',
  };

  const statusColors = {
    online: 'bg-success-500',
    offline: 'bg-warm-400',
    busy: 'bg-danger-500',
  };

  const statusSizes = {
    xs: 'w-1.5 h-1.5 ring-1',
    sm: 'w-2 h-2 ring-1.5',
    md: 'w-2.5 h-2.5 ring-2',
    lg: 'w-3 h-3 ring-2',
    xl: 'w-3.5 h-3.5 ring-2',
  };

  const hasImage = src && !imageError;
  const initials = getInitials(name || alt);
  const colorClass = hashColor(name || alt);

  return (
    <div className={`relative inline-flex shrink-0 select-none ${className}`}>
      <div
        className={`
          rounded-full overflow-hidden flex items-center justify-center font-semibold tracking-wider
          border border-warm-200/60
          ${sizes[size] || sizes.md}
          ${hasImage ? 'bg-warm-100' : colorClass}
        `}
      >
        {hasImage ? (
          <img
            src={src}
            alt={alt || name}
            onError={() => setImageError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}
      </div>

      {status && (
        <span
          className={`
            absolute bottom-0 right-0 rounded-full ring-white
            ${statusColors[status] || statusColors.offline}
            ${statusSizes[size] || statusSizes.md}
          `}
          aria-hidden="true"
        />
      )}
    </div>
  );
};

export default Avatar;
