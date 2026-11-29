import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Clock, Heart, Loader2, RotateCcw } from 'lucide-react';
import RelationshipStreakDisplay from './RelationshipStreakDisplay';
import { formatCountdownHoursMinutes, MAX_LOVE_REVIVES } from '../../utils/loveStreak';
import { formatDateTime } from '../../utils/formatDate';

const BURST_PARTICLES = [
  { x: -34, y: -30, rotate: -18 },
  { x: 34, y: -28, rotate: 16 },
  { x: -42, y: 10, rotate: -24 },
  { x: 42, y: 8, rotate: 22 },
  { x: 0, y: -44, rotate: 0 },
];

/**
 * TikTok-style mutual daily love streak card:
 * - Single heart check-in button with spring 'pop' animation and particle feedback.
 * - Live relationship streak counter that updates dynamically on heart click.
 * - Up to 5 love-revive chances ("Hồi sinh tình yêu") to restore a broken streak; locked after 5 uses.
 */
const LoveStreakCard = ({
  couple,
  streak,
  busyAction,
  onHeartCheckIn,
  onReviveStreak,
}) => {
  const reducedMotion = useReducedMotion();
  const [popTick, setPopTick] = useState(0);
  const [countdownMs, setCountdownMs] = useState(streak?.msUntilDayEnd ?? 0);
  const [noteInput, setNoteInput] = useState(streak?.myNote || '');

  useEffect(() => {
    setCountdownMs(streak?.msUntilDayEnd ?? 0);
  }, [streak?.msUntilDayEnd]);

  useEffect(() => {
    if (streak?.myNote !== undefined) {
      setNoteInput(streak.myNote);
    }
  }, [streak?.myNote]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdownMs((prev) => Math.max(0, prev - 60000));
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  if (!streak) return null;

  const isOwner = couple?.isOwner;
  const myProfile = isOwner ? couple?.owner : couple?.partner;
  const partnerProfile = isOwner ? couple?.partner : couple?.owner;

  const maxRevives = streak.maxRevives ?? MAX_LOVE_REVIVES;
  const revivesRemaining = streak.revivesRemaining ?? MAX_LOVE_REVIVES;
  const checkingIn = busyAction === 'heart';
  const reviving = busyAction === 'revive';
  const isBroken = streak.status === 'broken';

  const handleHeartClick = async () => {
    setPopTick((tick) => tick + 1);
    await onHeartCheckIn?.(noteInput);
  };

  return (
    <section
      className="bg-white rounded-3xl border border-rose-100 p-6 sm:p-7 shadow-sm space-y-6"
      aria-label="Chuỗi thả tim giữ ngày yêu"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <RelationshipStreakDisplay
          count={streak.count}
          lostCount={streak.lostCount}
          bestCount={streak.bestCount}
          status={streak.status}
          myCheckedToday={streak.myCheckedToday}
          partnerCheckedToday={streak.partnerCheckedToday}
        />

        <div className="flex flex-col items-center sm:items-end gap-2 shrink-0">
          <div className="round-ui relative flex items-center justify-center">
            {/* Radiating burst particles & ripple ring on pop click */}
            <AnimatePresence>
              {!reducedMotion && popTick > 0 && (
                <motion.span
                  key={`ring-${popTick}`}
                  initial={{ scale: 0.85, opacity: 0.7 }}
                  animate={{ scale: 1.75, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute w-20 h-20 rounded-full border-2 border-[#fb7185]"
                  aria-hidden="true"
                />
              )}
            </AnimatePresence>

            {!reducedMotion && popTick > 0 && BURST_PARTICLES.map((p, idx) => (
              <motion.span
                key={`p-${popTick}-${idx}`}
                initial={{ x: 0, y: 0, scale: 0.4, opacity: 0.95 }}
                animate={{ x: p.x, y: p.y, scale: 1.05, opacity: 0 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                className="pointer-events-none absolute text-[#e11d48]"
                aria-hidden="true"
              >
                <Heart className="w-3.5 h-3.5 fill-[#e11d48]" />
              </motion.span>
            ))}

            <motion.button
              type="button"
              onClick={handleHeartClick}
              disabled={checkingIn || streak.myCheckedToday}
              data-testid="heart-streak-button"
              data-pop-tick={popTick}
              aria-label={streak.myCheckedToday ? 'Bạn đã gửi tim hôm nay' : 'Thả tim giữ chuỗi hôm nay'}
              whileHover={!streak.myCheckedToday && !reducedMotion ? { scale: 1.07 } : undefined}
              whileTap={!streak.myCheckedToday && !reducedMotion ? { scale: 0.9 } : undefined}
              animate={
                reducedMotion
                  ? undefined
                  : popTick > 0
                    ? { scale: [1, 1.32, 0.88, 1.1, 1], rotate: [0, -10, 8, -3, 0] }
                    : { scale: 1, rotate: 0 }
              }
              transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
              className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e11d48] focus-visible:ring-offset-2 ${
                streak.myCheckedToday
                  ? 'bg-[#e11d48] text-white shadow-md cursor-default'
                  : 'bg-[#fff1f2] text-[#e11d48] border-2 border-[#fda4af] hover:bg-[#ffe4e6] hover:border-[#fb7185] cursor-pointer'
              }`}
            >
              {checkingIn ? (
                <Loader2 className="w-8 h-8 animate-spin" />
              ) : (
                <Heart className={`w-10 h-10 ${streak.myCheckedToday ? 'fill-white text-white' : 'fill-[#f43f5e] text-[#e11d48]'}`} />
              )}
            </motion.button>
          </div>

          <span className="text-xs font-semibold text-gray-700 whitespace-nowrap">
            {streak.myCheckedToday
              ? 'Bạn đã gửi tim hôm nay'
              : 'Bấm trái tim để gửi hôm nay'}
          </span>
        </div>
      </div>

      {/* Mutual check-in status & daily deadline */}
      <div className="pt-4 border-t border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div className="flex items-center justify-between gap-3 py-2 border-b md:border-b-0 md:border-r border-gray-100 md:pr-4">
          <div className="min-w-0">
            <p className="text-xs text-gray-500">Bạn</p>
            <p className="font-semibold text-gray-900 truncate">{myProfile?.fullName || 'Bạn'}</p>
          </div>
          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${streak.myCheckedToday ? 'text-[#e11d48]' : 'text-gray-500'}`}>
            {streak.myCheckedToday ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                Đã gửi tim{streak.myCheckedAt ? ` · ${formatDateTime(streak.myCheckedAt, { seconds: false }).split(' ').slice(-1)[0]}` : ''}
              </>
            ) : 'Chưa gửi tim hôm nay'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 py-2">
          <div className="min-w-0">
            <p className="text-xs text-gray-500">Người ấy</p>
            <p className="font-semibold text-gray-900 truncate">{partnerProfile?.fullName || 'Người ấy'}</p>
          </div>
          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${streak.partnerCheckedToday ? 'text-[#e11d48]' : 'text-amber-700'}`}>
            {streak.partnerCheckedToday ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                Đã gửi tim{streak.partnerCheckedAt ? ` · ${formatDateTime(streak.partnerCheckedAt, { seconds: false }).split(' ').slice(-1)[0]}` : ''}
              </>
            ) : 'Đang chờ người ấy gửi tim'}
          </span>
        </div>
      </div>

      {/* Ephemeral daily love note input & display */}
      <div className="pt-4 border-t border-gray-100 space-y-4">
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
          <div className="relative flex-1">
            <input
              type="text"
              maxLength={120}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Gửi lời nhắn yêu thương ngắn trong ngày (chỉ hiện hôm nay)..."
              className="w-full rounded-xl border border-rose-200 bg-rose-50/40 px-4 py-2.5 text-sm text-gray-800 placeholder-rose-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#e11d48]"
            />
          </div>
          {streak.myCheckedToday && (
            <button
              type="button"
              onClick={handleHeartClick}
              disabled={checkingIn}
              className="btn-secondary px-4 py-2.5 text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1.5"
            >
              {checkingIn ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Cập nhật lời nhắn
            </button>
          )}
        </div>

        {/* Display today's ephemeral love notes */}
        {(streak.myNote || streak.partnerNote) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="rounded-2xl bg-rose-50/70 border border-rose-100 p-3.5 text-xs space-y-1">
              <p className="font-semibold text-rose-800 flex items-center justify-between">
                <span>Lời nhắn của bạn hôm nay</span>
                {streak.myCheckedAt && <span className="text-[10px] text-gray-500 font-normal">{formatDateTime(streak.myCheckedAt, { seconds: false }).split(' ').slice(-1)[0]}</span>}
              </p>
              <p className="text-gray-700 italic">
                {streak.myNote ? `“${streak.myNote}”` : <span className="text-gray-400 not-italic">Chưa có lời nhắn hôm nay.</span>}
              </p>
            </div>

            <div className="rounded-2xl bg-pink-50/70 border border-pink-100 p-3.5 text-xs space-y-1">
              <p className="font-semibold text-pink-800 flex items-center justify-between">
                <span>Lời nhắn của {partnerProfile?.fullName || 'Người ấy'} hôm nay</span>
                {streak.partnerCheckedAt && <span className="text-[10px] text-gray-500 font-normal">{formatDateTime(streak.partnerCheckedAt, { seconds: false }).split(' ').slice(-1)[0]}</span>}
              </p>
              <p className="text-gray-700 italic">
                {streak.partnerNote ? `“${streak.partnerNote}”` : <span className="text-gray-400 not-italic">Đang chờ lời nhắn từ người ấy...</span>}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Broken streak revival panel & 5 love revives tracker */}
      <div className="pt-4 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-xs font-semibold text-gray-800">
              Lượt hồi sinh tình yêu:
            </span>
            <div className="inline-flex items-center gap-1.5" aria-label={`Còn ${revivesRemaining} trên ${maxRevives} lượt hồi sinh`}>
              {Array.from({ length: maxRevives }).map((_, idx) => {
                const available = idx < revivesRemaining;
                return (
                  <Heart
                    key={idx}
                    className={`w-4 h-4 transition-colors ${available ? 'text-[#e11d48] fill-[#e11d48]' : 'text-gray-200 fill-gray-100'}`}
                    aria-hidden="true"
                  />
                );
              })}
            </div>
            <span className="text-xs font-semibold tabular-nums text-gray-700">
              {revivesRemaining}/{maxRevives} lượt còn lại
            </span>
          </div>

          {isBroken ? (
            <p className="text-xs text-amber-800">
              {streak.revivesExhausted
                ? `Hai bạn đã dùng hết ${maxRevives} lượt hồi sinh, không thể khôi phục chuỗi ${streak.lostCount} ngày trước đó. Hãy cùng thả tim hôm nay để bắt đầu chuỗi mới!`
                : `Hai bạn đã bỏ lỡ một ngày nên chuỗi ${streak.lostCount} ngày bị mất. Dùng 1 lượt hồi sinh để khôi phục ngay.`}
            </p>
          ) : (
            <p className="text-xs text-gray-500 inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-gray-400" aria-hidden="true" />
              Cả hai gửi tim trong ngày để giữ chuỗi · Còn <span className="tabular-nums font-medium text-gray-700">{formatCountdownHoursMinutes(countdownMs)}</span>
            </p>
          )}
        </div>

        {isBroken && (
          streak.canRevive ? (
            <button
              type="button"
              onClick={onReviveStreak}
              disabled={reviving}
              data-testid="revive-streak-button"
              className="btn-primary px-4 py-2 text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {reviving ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
              Hồi sinh tình yêu ({revivesRemaining}/{maxRevives})
            </button>
          ) : (
            <button
              type="button"
              disabled
              data-testid="revive-exhausted-button"
              className="px-4 py-2 rounded-xl border border-gray-200 bg-gray-100 text-gray-400 text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-not-allowed"
            >
              Đã hết {maxRevives}/{maxRevives} lượt hồi sinh
            </button>
          )
        )}
      </div>
    </section>
  );
};

export default LoveStreakCard;
