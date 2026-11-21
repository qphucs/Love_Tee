import { forwardRef, useId } from 'react';
import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export const Input = forwardRef(({
  label,
  helperText,
  error,
  icon: IconLeft,
  iconRight: IconRight,
  clearable = false,
  onClear,
  size = 'md',
  disabled = false,
  required = false,
  tabular = false,
  className = '',
  inputClassName = '',
  id: customId,
  value,
  ...props
}, ref) => {
  const generatedId = useId();
  const id = customId || generatedId;
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;

  const sizes = {
    sm: 'h-8 text-xs px-2.5',
    md: 'h-10 text-sm px-3.5',
    lg: 'h-12 text-base px-4',
  };

  return (
    <div className={`w-full ${className}`}>
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-warm-700 mb-1.5 select-none">
          {label} {required && <span className="text-danger-500">*</span>}
        </label>
      )}

      <div className="relative flex items-center">
        {IconLeft && (
          <span className="absolute left-3 text-warm-400 pointer-events-none flex items-center justify-center">
            <IconLeft className="w-4 h-4" aria-hidden="true" />
          </span>
        )}

        <input
          ref={ref}
          id={id}
          disabled={disabled}
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={`
            w-full bg-white border rounded-[8px] transition-all duration-150 ease-out
            placeholder:text-warm-400 text-warm-900 outline-none
            focus-visible:ring-2 focus-visible:ring-offset-0
            disabled:bg-warm-50 disabled:text-warm-400 disabled:cursor-not-allowed
            ${tabular ? 'tabular-nums' : ''}
            ${IconLeft ? 'pl-9' : ''}
            ${IconRight || (clearable && value) ? 'pr-9' : ''}
            ${error
              ? 'border-danger-300 focus-visible:border-danger-500 focus-visible:ring-danger-500/20'
              : 'border-warm-200 hover:border-warm-300 focus-visible:border-primary-500 focus-visible:ring-primary-500/20'
            }
            ${sizes[size] || sizes.md}
            ${inputClassName}
          `}
          {...props}
        />

        {clearable && value && !disabled && (
          <button
            type="button"
            onClick={onClear}
            className="absolute right-2.5 p-1 text-warm-400 hover:text-warm-700 hover:bg-warm-100 rounded-full transition-colors"
            aria-label="Xóa nội dung"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {!clearable && IconRight && (
          <span className="absolute right-3 text-warm-400 pointer-events-none flex items-center justify-center">
            <IconRight className="w-4 h-4" aria-hidden="true" />
          </span>
        )}
      </div>

      <AnimatePresence mode="wait">
        {error ? (
          <motion.p
            key="err"
            id={errorId}
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="mt-1.5 text-xs text-danger-600 font-medium"
          >
            {error}
          </motion.p>
        ) : helperText ? (
          <p id={helperId} className="mt-1.5 text-xs text-warm-500">
            {helperText}
          </p>
        ) : null}
      </AnimatePresence>
    </div>
  );
});

Input.displayName = 'Input';

export default Input;
