import { useEffect, useState } from 'react';
import { coupleApi } from '../../services/coupleApi';

/**
 * Bảng xếp hạng cặp đôi on the login page: the couples together the longest, with their love days.
 * Shown only when the ranking loads; nothing is shown on error or when there is no couple yet.
 */
const CoupleRanking = () => {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let cancelled = false;
    coupleApi.ranking(5)
      .then((data) => { if (!cancelled) setRows(Array.isArray(data) ? data : []); })
      .catch(() => { if (!cancelled) setRows([]); });
    return () => { cancelled = true; };
  }, []);

  if (!rows || rows.length === 0) return null;

  return (
    <section aria-label="Bảng xếp hạng cặp đôi" className="border-t border-cream/15 pt-5">
      <p className="eyebrow mb-3 text-cream/70">Bảng xếp hạng cặp đôi</p>
      <ol className="flex flex-col">
        {rows.map((row) => (
          <li key={row.rank} className="flex items-center gap-4 border-b border-cream/15 py-3 text-sm text-cream/85">
            <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold ${row.rank === 1 ? 'bg-cream text-primary-700' : 'border border-cream/30'}`}>
              {row.rank}
            </span>
            <span className="min-w-0 flex-1 truncate">{row.coupleName}</span>
            <span className="shrink-0 tabular-nums text-cream/70">{row.loveDays} ngày</span>
          </li>
        ))}
      </ol>
    </section>
  );
};

export default CoupleRanking;
