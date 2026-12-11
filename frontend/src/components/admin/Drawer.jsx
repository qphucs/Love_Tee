import { useEffect } from 'react';
import { X } from 'lucide-react';

/**
 * Detail panel. Default: sliding from the right over the page (Escape closes it), full screen on a phone.
 * inline: the same panel as a sticky column beside the list (desktop); the list keeps its place.
 * footer: the action buttons, kept at the bottom while the content scrolls.
 */
const Drawer = ({ open, title, subtitle, badge, onClose, children, actions, footer, width = 'max-w-2xl', inline = false }) => {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const header = (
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
  );
  const bottom = footer && (
    <div className="sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 border-t border-gray-100 bg-white px-6 py-4">{footer}</div>
  );
  const label = typeof title === 'string' ? title : 'Chi tiết';

  if (inline) {
    return (
      <aside role="region" aria-label={label}
        className="sticky top-4 flex max-h-[calc(100vh-2rem)] lg:max-h-full w-full flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="flex-1 overflow-y-auto">
          {header}
          <div className="p-6 space-y-6">{children}</div>
          {bottom}
        </div>
      </aside>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-gray-900/40" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={label}
        className={`relative w-full ${width} h-full bg-white shadow-xl overflow-y-auto`}>
        {header}
        <div className="p-6 space-y-6">{children}</div>
        {bottom}
      </aside>
    </div>
  );
};

/** "Label: value" rows of a detail panel; oneLine puts every field on one wrapping line. */
export const DetailGrid = ({ rows, oneLine = false }) => {
  const items = rows.filter(Boolean);
  if (oneLine) {
    return (
      <dl className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
        {items.map(([label, value], index) => (
          <div key={label} className="inline-flex min-w-0 items-baseline gap-1">
            <dt className="whitespace-nowrap text-gray-500">{label}:</dt>
            <dd className="font-medium text-gray-900 break-words">{value ?? '—'}</dd>
            {index < items.length - 1 && <span className="text-gray-300" aria-hidden="true">·</span>}
          </div>
        ))}
      </dl>
    );
  }
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-gray-500">{label}</dt>
          <dd className="font-medium text-gray-900 break-words">{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
};

export default Drawer;
