import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { drawerRight, drawerLeft, modalPreset } from '../../utils/motion';

const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const Drawer = ({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  position = 'right', // 'right' | 'left'
  size = 'md', // 'sm' (max-w-md) | 'md' (max-w-lg) | 'lg' (max-w-2xl) | 'xl' (max-w-4xl) | 'full'
  closeDisabled = false,
}) => {
  const drawerRef = useRef(null);
  const titleId = useId();
  const descId = useId();

  const sizes = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
    full: 'max-w-full',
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
    const drawer = drawerRef.current;
    const first = drawer?.querySelector(FOCUSABLE);
    first?.focus();

    const handleKey = (event) => {
      if (event.key === 'Escape' && !closeDisabledRef.current) {
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== 'Tab' || !drawer) return;
      const focusable = [...drawer.querySelectorAll(FOCUSABLE)];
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

  const animationVariant = position === 'left' ? drawerLeft : drawerRight;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex overflow-hidden">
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

          {/* Drawer container */}
          <div className={`fixed inset-y-0 ${position === 'left' ? 'left-0' : 'right-0'} max-w-full flex z-10`}>
            <motion.div
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={description ? descId : undefined}
              variants={animationVariant}
              initial="initial"
              animate="animate"
              exit="exit"
              className={`
                w-screen ${sizes[size] || sizes.md} bg-white shadow-2xl flex flex-col h-full
                border-${position === 'left' ? 'r' : 'l'} border-warm-200/80 outline-none
              `}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-warm-100 bg-white shrink-0">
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
              <div className="flex-1 overflow-y-auto px-6 py-5 text-warm-800 text-sm">
                {children}
              </div>

              {/* Footer */}
              {footer && (
                <div className="px-6 py-4 border-t border-warm-100 flex items-center justify-end gap-3 bg-warm-50/60 shrink-0">
                  {footer}
                </div>
              )}
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default Drawer;
