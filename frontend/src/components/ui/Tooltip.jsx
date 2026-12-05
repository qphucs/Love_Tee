import { useState, useRef } from 'react';

export const Tooltip = ({
  content,
  children,
  position = 'top', // 'top' | 'bottom' | 'left' | 'right'
  delay = 150,
  className = '',
}) => {
  const [visible, setVisible] = useState(false);
  const timeoutRef = useRef(null);

  if (!content) return children;

  const show = () => {
    timeoutRef.current = setTimeout(() => setVisible(true), delay);
  };

  const hide = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setVisible(false);
  };

  const positions = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2',
  };

  return (
    <div
      className="relative inline-flex items-center"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      {children}

      <>
        {visible && (
          <div
            role="tooltip"
            className={`animate-fade-in 
              absolute z-50 pointer-events-none whitespace-nowrap
              px-2.5 py-1 text-xs font-medium text-white bg-neutral-900/90 
              rounded-[6px] shadow-sm select-none
              ${positions[position] || positions.top}
              ${className}
            `}
          >
            {content}
          </div>
        )}
      </>
    </div>
  );
};

export default Tooltip;
