/**
 * Two lines in one table cell: the main value and, under it, a small grey line (code, phone, how it was paid...).
 * align: 'left' | 'right' (money and quantities are right-aligned with tabular figures).
 */
export const CellStack = ({ primary, secondary, align = 'left', className = '' }) => (
  <div className={`min-w-0 ${align === 'right' ? 'text-right tabular-nums' : ''} ${className}`}>
    <div className="truncate text-warm-900">{primary ?? '—'}</div>
    {secondary != null && secondary !== '' && (
      <div className="mt-0.5 truncate text-xs text-warm-500">{secondary}</div>
    )}
  </div>
);

export default CellStack;
