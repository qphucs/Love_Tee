import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Heart } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import useLoveCounter from '../../hooks/useLoveCounter';
import coupleApi from '../../services/coupleApi';
import { formatDate } from '../../utils/formatDate';

const pad = (value) => String(value).padStart(2, '0');

/**
 * Love-day counter on the home banner. A paired customer sees their own days ticking every second; everyone else sees
 * an empty clock with a way to create the couple profile on /loveday.
 */
const HeroLoveCounter = () => {
  const { isAuthenticated, canShop } = useAuth();
  const enabled = isAuthenticated && canShop;
  const [loaded, setLoaded] = useState(null);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    coupleApi.summary()
      .then((summary) => { if (!cancelled) setLoaded(summary?.couple ?? null); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [enabled]);

  const couple = enabled ? loaded : null;
  const counter = useLoveCounter(couple?.pairedAt, couple?.serverNow);
  const next = couple?.nextMilestone;
  const daysLeft = counter && next ? Math.max(0, next.requiredDays - counter.days) : null;
  const clock = [
    ['Giờ', counter ? pad(counter.hours) : '--'],
    ['Phút', counter ? pad(counter.minutes) : '--'],
    ['Giây', counter ? pad(counter.seconds) : '--'],
  ];

  return (
    <div className="relative">
      <div className="absolute inset-0 translate-x-3 translate-y-3 rounded-xl border border-cream/25" aria-hidden="true" />
      <div className="relative flex min-h-[340px] flex-col items-center justify-center gap-4 rounded-xl bg-cream px-6 py-8 text-center text-ink xl:aspect-[3/2]">
        <p className="flex flex-wrap items-center justify-center gap-2 text-base font-semibold text-primary-700">
          {counter ? (
            <>
              <span>{couple.owner?.fullName}</span>
              <Heart className="h-4 w-4 fill-primary-600 text-primary-600" aria-hidden="true" />
              <span>{couple.partner?.fullName}</span>
            </>
          ) : (
            <>
              <Heart className="h-4 w-4 fill-primary-600 text-primary-600" aria-hidden="true" /> Đếm ngày yêu
            </>
          )}
        </p>

        <div>
          <p className="font-display text-[96px] font-bold leading-none tabular-nums text-primary-600 sm:text-[128px]">
            {counter ? counter.days : '---'}
          </p>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-warm-600">ngày bên nhau</p>
        </div>

        <div className="flex gap-3" aria-live="off">
          {clock.map(([label, value]) => (
            <div key={label} className="w-20 rounded-xl border border-primary-200 bg-white/70 py-2">
              <p className="font-display text-3xl font-semibold leading-none tabular-nums text-primary-700">{value}</p>
              <p className="mt-1 text-[10px] font-medium uppercase tracking-[0.16em] text-warm-500">{label}</p>
            </div>
          ))}
        </div>

        <p className="text-sm text-warm-600">
          {!counter ? 'Tạo hồ sơ cặp đôi để đếm từng ngày yêu và nhận quà cột mốc.'
            : next ? `Từ ${formatDate(couple.pairedAt)} · còn ${daysLeft} ngày tới mốc ${next.requiredDays} ngày`
              : `Bên nhau từ ${formatDate(couple.pairedAt)}`}
        </p>

        <Link to="/loveday" className="pill-red">
          {counter ? 'Xem Love Day' : 'Bắt đầu đếm'} <span className="pill-arrow"><ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
        </Link>
      </div>
    </div>
  );
};

export default HeroLoveCounter;
