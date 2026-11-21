import { forwardRef, useId } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export const Textarea = forwardRef(({
  label,
  helperText,
  error,
  rows = 3,
  disabled = false,
  required = false,
  maxLength,
  showCount = false,
  className = '',
  textareaClassName = '',
  id: customId,
  value,
  ...props
}, ref) => {
  const generatedId = useId();
  const id = customId || generatedId;
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;

  const currentLength = typeof value === 'string' ? value.length : 0;

  return (
    <div className={`w-full ${className}`}>
      <div className="flex items-center justify-between mb-1.5">
        {label && (
          <label htmlFor={id} className="block text-xs font-semibold text-warm-700 select-none">
            {label} {required && <span className="text-danger-500">*</span>}
          </label>
        )}
        {showCount && maxLength && (
          <span className="text-[11px] text-warm-400 tabular-nums">
            {currentLength}/{maxLength}
          </span>
        )}
      </div>

      <textarea
        ref={ref}
        id={id}
        rows={rows}
        disabled={disabled}
        maxLength={maxLength}
        value={value}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : helperText ? helperId : undefined}
        className={`
          w-full bg-white border rounded-[8px] p-3 text-sm transition-all duration-150 ease-out
          placeholder:text-warm-400 text-warm-900 outline-none
          focus-visible:ring-2 focus-visible:ring-offset-0
          disabled:bg-warm-50 disabled:text-warm-400 disabled:cursor-not-allowed
          ${error
            ? 'border-danger-300 focus-visible:border-danger-500 focus-visible:ring-danger-500/20'
            : 'border-warm-200 hover:border-warm-300 focus-visible:border-primary-500 focus-visible:ring-primary-500/20'
          }
          ${textareaClassName}
        `}
        {...props}
      />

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

Textarea.displayName = 'Textarea';

export default Textarea;
