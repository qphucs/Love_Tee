import { forwardRef, useId } from 'react';
import { ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export const Select = forwardRef(({
  label,
  helperText,
  error,
  options = [],
  children,
  size = 'md',
  disabled = false,
  required = false,
  className = '',
  selectClassName = '',
  id: customId,
  placeholder,
  ...props
}, ref) => {
  const generatedId = useId();
  const id = customId || generatedId;
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;

  const sizes = {
    sm: 'h-8 text-xs pl-2.5 pr-8',
    md: 'h-10 text-sm pl-3.5 pr-9',
    lg: 'h-12 text-base pl-4 pr-10',
  };

  return (
    <div className={`w-full ${className}`}>
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-warm-700 mb-1.5 select-none">
          {label} {required && <span className="text-danger-500">*</span>}
        </label>
      )}

      <div className="relative flex items-center">
        <select
          ref={ref}
          id={id}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={`
            w-full appearance-none bg-white border rounded-[8px] transition-all duration-150 ease-out
            text-warm-900 outline-none cursor-pointer
            focus-visible:ring-2 focus-visible:ring-offset-0
            disabled:bg-warm-50 disabled:text-warm-400 disabled:cursor-not-allowed
            ${error
              ? 'border-danger-300 focus-visible:border-danger-500 focus-visible:ring-danger-500/20'
              : 'border-warm-200 hover:border-warm-300 focus-visible:border-primary-500 focus-visible:ring-primary-500/20'
            }
            ${sizes[size] || sizes.md}
            ${selectClassName}
          `}
          {...props}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.length > 0
            ? options.map((opt) => {
                const val = typeof opt === 'object' ? opt.value : opt;
                const lbl = typeof opt === 'object' ? opt.label : opt;
                return (
                  <option key={val} value={val} disabled={opt.disabled}>
                    {lbl}
                  </option>
                );
              })
            : children}
        </select>

        <span className="absolute right-3 text-warm-400 pointer-events-none flex items-center justify-center">
          <ChevronDown className="w-4 h-4" aria-hidden="true" />
        </span>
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

Select.displayName = 'Select';

export default Select;
