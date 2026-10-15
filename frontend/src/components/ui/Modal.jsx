import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible modal: focus moves inside and is trapped (Tab / Shift+Tab), Escape closes,
 * focus returns to the element that opened it.
 */
const Modal = ({ open, title, onClose, children, footer, size = 'md', closeDisabled = false }) => {
  const dialogRef = useRef(null);
  const bodyRef = useRef(null);
  const titleId = useId();
  const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-3xl', xl: 'max-w-5xl' };
  // Pages pass a new onClose function on every render (onClose={() => setEditing(null)}). The effect below must not
  // depend on it: it used to run again after each key typed in the form and move the focus to the first button,
  // so a text field lost the focus after every character.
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
    // first field of the form (not the X button of the header), else the dialog itself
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
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-gray-900/50" onClick={closeDisabled ? undefined : onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative bg-white rounded-2xl shadow-xl w-full ${widths[size] || widths.md} max-h-[92vh] flex flex-col outline-none`}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-gray-100">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={closeDisabled}
            className="p-1 rounded-lg text-gray-400 hover:text-gray-600 disabled:opacity-40"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div ref={bodyRef} className="px-5 py-4 overflow-y-auto">{children}</div>
        {footer && <div className="px-5 py-4 border-t border-gray-100 flex flex-wrap justify-end gap-3">{footer}</div>}
      </div>
    </div>
  );
};

export default Modal;
