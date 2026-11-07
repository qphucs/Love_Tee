import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { modalPreset } from '../../utils/motion';

const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible Modal with framer-motion spring transitions, focus trap, Escape key handling,
 * and overflow lock.
 */
export const Modal = ({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  size = 'md',
  closeDisabled = false,
}) => {
  const dialogRef = useRef(null);
  const bodyRef = useRef(null);
  const titleId = useId();
  const descId = useId();

  const widths = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);
  useEffect(() => {
    onCloseRef.current = onClose;
    closeDisabledRef.current = closeDisabled;
  });

  useEffect(() => {
    if (!open) return undefined;
    const previouslyFocused = document.activeElement;
    const dialog = dialogRef.current;
    const first = bodyRef.current?.querySelector(FOCUSABLE) || dialog?.querySelector(FOCUSABLE);
    (first || dialog)?.focus();

    const handleKey = (event) => {
      if (event.key === 'Escape' && !closeDisabledRef.current) {
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const focusable = [...dialog.querySelectorAll(FOCUSABLE)];
      if (!focusable.length) return;
      const firstElement = focusable[0];
      const lastElement = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener('keydown', handleKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = overflow;
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus?.();
      }
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          {/* Backdrop */}
          <motion.div
            variants={modalPreset.backdrop}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed inset-0 bg-neutral-900/40 backdrop-blur-xs"
            onClick={closeDisabled ? undefined : onClose}
            aria-hidden="true"
          />

          {/* Dialog Container */}
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descId : undefined}
            tabIndex={-1}
            variants={modalPreset.dialog}
            initial="initial"
            animate="animate"
            exit="exit"
            className={`
              relative bg-white rounded-[20px] shadow-lg border border-warm-200/80
              w-full ${widths[size] || widths.md} max-h-[92vh] flex flex-col outline-none z-10 my-auto
            `}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 px-6 py-4.5 border-b border-warm-100">
              <div>
                <h2 id={titleId} className="text-lg font-semibold text-warm-900 leading-tight">
                  {title}
                </h2>
                {description && (
                  <p id={descId} className="text-xs text-warm-500 mt-1 leading-normal">
                    {description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={closeDisabled}
                className="p-1 rounded-[8px] text-warm-400 hover:text-warm-700 hover:bg-warm-100 transition-colors disabled:opacity-40 cursor-pointer shrink-0 -mr-1"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div ref={bodyRef} className="px-6 py-5 overflow-y-auto text-warm-800 text-sm">
              {children}
            </div>

            {/* Footer */}
            {footer && (
              <div className="px-6 py-4 border-t border-warm-100 flex flex-wrap items-center justify-end gap-3 bg-warm-50/50 rounded-b-[20px]">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default Modal;
