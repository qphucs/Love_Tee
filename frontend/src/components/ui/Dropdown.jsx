import { useState, useRef, useEffect } from 'react';

export const Dropdown = ({
  trigger,
  children,
  align = 'right', // 'right' | 'left'
  className = '',
  menuClassName = '',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={`relative inline-block text-left ${className}`}>
      <div onClick={() => setOpen((prev) => !prev)}>
        {typeof trigger === 'function' ? trigger({ open }) : trigger}
      </div>

      <>
        {open && (
          <div
            onClick={() => setOpen(false)}
            className={`animate-fade-in 
              absolute z-40 mt-1.5 w-56 rounded-lg bg-white p-1.5 shadow-lg border border-warm-200/80
              focus:outline-none origin-top-${align}
              ${align === 'right' ? 'right-0' : 'left-0'}
              ${menuClassName}
            `}
          >
            {children}
          </div>
        )}
      </>
    </div>
  );
};

export const DropdownItem = ({
  children,
  icon: Icon,
  danger = false,
  disabled = false,
  onClick,
  className = '',
  ...props
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={disabled ? undefined : onClick}
    className={`
      w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors
      select-none text-left cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed
      ${danger
        ? 'text-danger-600 hover:bg-danger-50 active:bg-danger-100'
        : 'text-warm-700 hover:bg-warm-100/70 hover:text-warm-900 active:bg-warm-200/50'
      }
      ${className}
    `}
    {...props}
  >
    {Icon && <Icon className="w-4 h-4 shrink-0 text-current" />}
    <span className="flex-1 truncate">{children}</span>
  </button>
);

export const DropdownDivider = () => (
  <div className="my-1 h-px bg-warm-100 -mx-1" />
);

export const DropdownLabel = ({ children }) => (
  <div className="px-3 py-1.5 text-[11px] font-semibold text-warm-400 uppercase tracking-wider select-none">
    {children}
  </div>
);

export default Dropdown;
