import { ChevronDown, ChevronsDownUp, ChevronsUpDown } from 'lucide-react';

/**
 * A table row whose details open right under it (child data: variants, stock history, sales history).
 * children: the main <td> cells; detail: what opens below, across the whole table (colSpan = every column, chevron
 * included); several rows can be open at once (the caller keeps the open ids).
 */
export const ExpandableRow = ({ children, detail, colSpan, expanded, onToggle, label = 'chi tiết', className = '' }) => (
  <>
    <tr className={`transition-colors ${expanded ? 'bg-primary-50/60' : 'hover:bg-warm-50/70'} ${className}`}>
      {children}
      <td className="w-12 px-2 py-3 text-right">
        <button type="button" onClick={onToggle} aria-expanded={expanded}
          aria-label={`${expanded ? 'Thu gọn' : 'Mở rộng'} ${label}`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-warm-500 hover:bg-warm-100 hover:text-warm-900">
          <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </td>
    </tr>
    {expanded && (
      <tr className="bg-warm-50/70">
        <td colSpan={colSpan} className="px-4 pb-4 pt-1">{detail}</td>
      </tr>
    )}
  </>
);

/** Grid of small figures inside an opened row: [[label, value], ...]; falsy entries are skipped. */
export const DetailFigures = ({ items }) => (
  <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
    {items.filter(Boolean).map(([label, value]) => (
      <div key={label} className="rounded-xl bg-white px-3 py-2 shadow-xs">
        <dt className="text-xs text-warm-500">{label}</dt>
        <dd className="mt-0.5 text-sm font-semibold text-warm-900 tabular-nums break-words">{value ?? '—'}</dd>
      </div>
    ))}
  </dl>
);

/** "Mở rộng tất cả / Thu gọn tất cả" above a table of expandable rows. */
export const ExpandAllButton = ({ allOpen, onClick, disabled = false, labels = ['Mở rộng tất cả', 'Thu gọn tất cả'] }) => (
  <button type="button" onClick={onClick} disabled={disabled}
    className="inline-flex items-center gap-1.5 rounded-lg bg-warm-100 px-3 py-1.5 text-xs font-semibold text-warm-700 hover:bg-warm-200 disabled:opacity-50">
    {allOpen ? <ChevronsDownUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden="true" />}
    {allOpen ? labels[1] : labels[0]}
  </button>
);

export default ExpandableRow;
