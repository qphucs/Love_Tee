import { useEffect, useState } from 'react';
import { Crown } from 'lucide-react';
import coupleApi from '../../services/coupleApi';

/**
 * Bảng xếp hạng cặp đôi from TOP 1: the couples together the longest (love days). Public, names and days only.
 * Hidden when it does not load or there is no couple yet.
 */
const CoupleLeaderboard = ({ variant = 'card' }) => {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let cancelled = false;
    coupleApi.ranking(10)
      .then((data) => { if (!cancelled) setRows(Array.isArray(data) ? data : []); })
      .catch(() => { if (!cancelled) setRows([]); });
    return () => { cancelled = true; };
  }, []);

  if (!rows || rows.length === 0) return null;
  const banner = variant === 'banner';
  const [first, ...others] = banner ? rows.slice(0, 4) : rows;

  const body = (
    <>
      <h2 id="couple-leaderboard" className={`font-display font-bold uppercase text-ink ${banner ? 'text-lg' : 'text-xl'}`}>Bảng xếp hạng cặp đôi</h2>
      <p className={`mt-1 text-warm-500 ${banner ? 'text-xs' : 'text-sm'}`}>Xếp theo số ngày yêu, từ cặp yêu lâu nhất.</p>

      <div className="mt-5 flex items-center gap-4 rounded-xl bg-primary-600 px-5 py-4 text-cream">
        <Crown className="h-7 w-7 shrink-0 text-cream" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-cream/70">Top 1</p>
          <p className="truncate font-display text-lg font-bold">{first.coupleName}</p>
        </div>
        <p className="shrink-0 text-right">
          <span className="block font-display text-2xl font-bold tabular-nums">{first.loveDays}</span>
          <span className="text-xs text-cream/70">ngày yêu</span>
        </p>
      </div>

      {others.length > 0 && (
        <ol className="mt-4 divide-y divide-warm-100">
          {others.map((row) => (
            <li key={row.rank} className="flex items-center gap-4 py-3 text-sm">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-warm-200 font-display text-xs font-bold text-warm-700">
                {row.rank}
              </span>
              <span className="min-w-0 flex-1 truncate text-ink">{row.coupleName}</span>
              <span className="shrink-0 tabular-nums text-warm-500">{row.loveDays} ngày</span>
            </li>
          ))}
        </ol>
      )}
    </>
  );

  if (banner) {
    return (
      <section aria-labelledby="couple-leaderboard" className="relative">
        <div className="absolute inset-0 translate-x-3 translate-y-3 rounded-xl border border-cream/25" aria-hidden="true" />
        <div className="relative flex min-h-[340px] flex-col justify-center rounded-xl bg-cream p-6 text-ink">
          {body}
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="couple-leaderboard" className="rounded-2xl border border-warm-200 bg-white p-6">
      {body}
    </section>
  );
};

export default CoupleLeaderboard;
