import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Flame, Heart, ShieldAlert } from 'lucide-react';

/**
 * Visual Relationship Streak Counter: renders an SVG completion ring (0/2 -> 1/2 -> 2/2)
 * around the live streak day count, animating cleanly whenever heart check-ins advance the count.
 */
const RelationshipStreakDisplay = ({
  count = 0,
  lostCount = 0,
  bestCount = 0,
  status = 'new',
  myCheckedToday = false,
  partnerCheckedToday = false,
}) => {
  const reducedMotion = useReducedMotion();
  const isBroken = status === 'broken';
  const bothDone = myCheckedToday && partnerCheckedToday;
  const checkInStep = (myCheckedToday ? 1 : 0) + (partnerCheckedToday ? 1 : 0);

  // Ring geometry (SVG arc for daily mutual progress)
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const progressFraction = isBroken ? 0 : checkInStep === 2 ? 1 : checkInStep === 1 ? 0.5 : 0;
  const dashOffset = circumference * (1 - progressFraction);

  const ringStroke = isBroken
    ? '#cbd5e1'
    : bothDone
      ? '#e11d48'
      : checkInStep === 1
        ? '#f43f5e'
        : '#fda4af';

  const statusText = isBroken
    ? `Đã mất chuỗi ${lostCount} ngày`
    : bothDone
      ? 'Cả hai đã giữ chuỗi hôm nay'
      : checkInStep === 1
        ? 'Đã có 1/2 tim hôm nay'
        : 'Chưa có lượt thả tim hôm nay';

  return (
    <div
      className="flex flex-col sm:flex-row items-center gap-5"
      data-testid="relationship-streak-display"
      data-streak-count={count}
      data-streak-status={status}
    >
      <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
        <svg className="w-28 h-28 -rotate-90" viewBox="0 0 104 104" aria-hidden="true">
          <circle
            cx="52"
            cy="52"
            r={radius}
            fill="none"
            stroke="#f3eae0"
            strokeWidth="7"
          />
          <motion.circle
            cx="52"
            cy="52"
            r={radius}
            fill="none"
            stroke={ringStroke}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={false}
            animate={{ strokeDashoffset: dashOffset }}
            transition={reducedMotion ? { duration: 0 } : { duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          {isBroken ? (
            <ShieldAlert className="w-5 h-5 text-slate-400 mb-0.5" aria-hidden="true" />
          ) : (
            <Flame
              className={`w-5 h-5 mb-0.5 transition-colors ${bothDone ? 'text-[#e11d48] fill-[#e11d48]' : checkInStep === 1 ? 'text-[#f43f5e] fill-[#fda4af]' : 'text-slate-400'}`}
              aria-hidden="true"
            />
          )}
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={`${count}-${status}`}
              initial={reducedMotion ? { opacity: 1 } : { scale: 0.72, opacity: 0, y: 6 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { scale: 1.15, opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className={`text-3xl font-extrabold leading-none tabular-nums ${isBroken ? 'text-slate-400' : 'text-gray-900'}`}
              aria-label={`Chuỗi hiện tại ${count} ngày`}
            >
              {count}
            </motion.span>
          </AnimatePresence>
          <span className="text-[11px] font-medium text-gray-500 mt-0.5">ngày</span>
        </div>
      </div>

      <div className="text-center sm:text-left min-w-0">
        <p className="text-xs font-medium text-gray-500">Chuỗi giữ tim mỗi ngày</p>
        <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mt-0.5">
          {isBroken ? (
            <span>Chuỗi đã tạm gián đoạn</span>
          ) : count > 0 ? (
            <span>
              <span className="tabular-nums text-[#e11d48]">{count}</span> ngày liên tiếp bên nhau
            </span>
          ) : (
            <span>Bắt đầu chuỗi yêu đầu tiên</span>
          )}
        </h2>
        <div className="mt-1.5 flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1 text-xs text-gray-600">
          <span className={isBroken ? 'font-semibold text-amber-700' : bothDone ? 'font-semibold text-[#be123c]' : 'font-medium text-gray-700'}>
            {statusText}
          </span>
          <span aria-hidden="true" className="text-gray-300">·</span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Heart className="w-3 h-3 text-[#e11d48] fill-[#e11d48]" aria-hidden="true" />
            Kỷ lục: <strong className="text-gray-800">{bestCount}</strong> ngày
          </span>
        </div>
      </div>
    </div>
  );
};

export default RelationshipStreakDisplay;
