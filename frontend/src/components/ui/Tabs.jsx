import { useId } from 'react';
import { motion } from 'framer-motion';

export const Tabs = ({
  tabs = [], // [{ id, label, icon: Icon, count, disabled }]
  activeId,
  onChange,
  variant = 'underline', // 'underline' | 'pills'
  size = 'md', // 'sm' | 'md'
  className = '',
}) => {
  const layoutId = useId();

  const sizes = {
    sm: 'text-xs py-1.5 px-3',
    md: 'text-sm py-2 px-4',
  };

  return (
    <div
      role="tablist"
      className={`
        flex items-center gap-1 overflow-x-auto no-scrollbar select-none
        ${variant === 'underline' ? 'border-b border-warm-200' : 'bg-warm-100/70 p-1 rounded-[12px]'}
        ${className}
      `}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeId;
        const Icon = tab.icon;

        if (variant === 'underline') {
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={isActive}
              disabled={tab.disabled}
              onClick={() => !tab.disabled && onChange?.(tab.id)}
              className={`
                relative inline-flex items-center gap-2 font-medium transition-colors duration-150 ease-out
                ${sizes[size] || sizes.md}
                ${isActive ? 'text-primary-600' : 'text-warm-600 hover:text-warm-900'}
                ${tab.disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}
              `}
            >
              {Icon && <Icon className="w-4 h-4 shrink-0" />}
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`
                    px-1.5 py-0.2 text-[10px] font-semibold rounded-full tabular-nums
                    ${isActive ? 'bg-primary-100 text-primary-700' : 'bg-warm-200 text-warm-700'}
                  `}
                >
                  {tab.count}
                </span>
              )}

              {isActive && (
                <motion.div
                  layoutId={`tab-underline-${layoutId}`}
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-600 rounded-full"
                  transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                />
              )}
            </button>
          );
        }

        // 'pills' variant
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            disabled={tab.disabled}
            onClick={() => !tab.disabled && onChange?.(tab.id)}
            className={`
              relative z-10 inline-flex items-center gap-2 font-medium rounded-[8px] transition-colors duration-150 ease-out
              ${sizes[size] || sizes.md}
              ${isActive ? 'text-warm-900 font-semibold' : 'text-warm-600 hover:text-warm-900'}
              ${tab.disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}
            `}
          >
            {isActive && (
              <motion.div
                layoutId={`tab-pill-${layoutId}`}
                className="absolute inset-0 bg-white rounded-[8px] shadow-xs -z-10"
                transition={{ type: 'spring', stiffness: 450, damping: 35 }}
              />
            )}
            {Icon && <Icon className="w-4 h-4 shrink-0" />}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`
                  px-1.5 py-0.2 text-[10px] font-semibold rounded-full tabular-nums
                  ${isActive ? 'bg-warm-100 text-warm-800' : 'bg-warm-200 text-warm-700'}
                `}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export default Tabs;
