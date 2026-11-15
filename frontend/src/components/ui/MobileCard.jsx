import { ChevronRight } from 'lucide-react';

/**
 * One item of a list shown as cards under 768px instead of a table: line 1 = code + status pill, line 2 = name and a
 * small line on the left, the amount on the right. The whole card opens the detail.
 */
export const MobileCard = ({ code, status, title, subtitle, amount, onClick, active = false, children }) => (
  <button type="button" onClick={onClick}
    className={`w-full rounded-[16px] p-4 text-left shadow-xs transition-colors ${active ? 'bg-primary-50' : 'bg-white hover:bg-warm-50'}`}>
    <div className="flex items-center justify-between gap-3">
      <span className="min-w-0 truncate font-mono text-sm font-semibold text-warm-900">{code}</span>
      <span className="flex shrink-0 items-center gap-1">{status}<ChevronRight className="h-4 w-4 text-warm-400" aria-hidden="true" /></span>
    </div>
    <div className="mt-2 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate text-sm text-warm-900">{title}</p>
        {subtitle && <p className="truncate text-xs text-warm-500">{subtitle}</p>}
      </div>
      {amount != null && <span className="shrink-0 text-sm font-semibold tabular-nums text-warm-900">{amount}</span>}
    </div>
    {children}
  </button>
);

export default MobileCard;
