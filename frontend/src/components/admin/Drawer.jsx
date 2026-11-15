import { useEffect } from 'react';
import { X } from 'lucide-react';

/**
 * Detail panel sliding from the right (same look as the invoice drawer). Escape closes it. Full screen on a phone;
 * footer: the action buttons, kept at the bottom while the content scrolls.
 */
const Drawer = ({ open, title, subtitle, badge, onClose, children, actions, footer, width = 'max-w-2xl' }) => {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-gray-900/40" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Chi tiết'}
        className={`relative w-full ${width} h-full bg-white shadow-xl overflow-y-auto`}>
        <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-start justify-between gap-3 z-10">
          <div className="min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-lg font-bold text-gray-900 truncate">{title}</h2>
              {badge}
            </div>
            {subtitle && <p className="text-sm text-gray-500 mt-0.5">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {actions}
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100" aria-label="Đóng">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        <div className="p-6 space-y-6">{children}</div>
        {footer && (
          <div className="sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 border-t border-gray-100 bg-white px-6 py-4">{footer}</div>
        )}
      </aside>
    </div>
  );
};

/** "Label: value" rows of a detail panel. */
export const DetailGrid = ({ rows }) => (
  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
    {rows.filter(Boolean).map(([label, value]) => (
      <div key={label} className="min-w-0">
        <dt className="text-gray-500">{label}</dt>
        <dd className="font-medium text-gray-900 break-words">{value ?? '—'}</dd>
      </div>
    ))}
  </dl>
);

export default Drawer;
