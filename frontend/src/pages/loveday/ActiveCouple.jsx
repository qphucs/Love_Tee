import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  Gift,
  Heart,
  Loader2,
  Lock,
  LogOut,
  PartyPopper,
  Pencil,
  Sparkles,
  Star,
  XCircle,
} from 'lucide-react';
import { formatDate, formatDateTime, toDate } from '../../utils/formatDate';
import { REWARD_ICONS } from '../../utils/loveRewardOptions';
import useLoveCounter from '../../hooks/useLoveCounter';

const pad = (value) => String(value).padStart(2, '0');

const STATE_STYLE = {
  claimed: { dot: 'bg-emerald-500 text-white shadow-sm', card: 'border-emerald-200 bg-emerald-50/60 shadow-sm', label: 'Đã nhận' },
  achieved: { dot: 'bg-rose-500 text-white ring-4 ring-rose-100 shadow-md animate-pulse', card: 'border-rose-200 bg-white shadow-md ring-1 ring-rose-100', label: 'Chờ nhận' },
  expired: { dot: 'bg-gray-300 text-white', card: 'border-gray-100 bg-gray-50', label: 'Hết hiệu lực' },
  locked: { dot: 'bg-white text-gray-400 border border-gray-200', card: 'border-gray-100 bg-white', label: 'Chưa đạt' },
};

/** Timeline step: claimed, achieved, expired, locked. */
const TimelineItem = ({ item, onClaim, claiming }) => {
  const style = STATE_STYLE[item.state] || STATE_STYLE.locked;
  const Icon = item.state === 'claimed' ? CheckCircle2 : item.state === 'locked' ? Lock
    : item.state === 'expired' ? XCircle : REWARD_ICONS[item.rewardType] || Gift;
  const voucher = item.reward?.customerVoucher;

  return (
    <li className="relative pl-12">
      <span className={`absolute left-0 top-3 w-9 h-9 rounded-full flex items-center justify-center ${style.dot} transition-transform hover:scale-110`}>
        <Icon className="w-4 h-4" />
      </span>
      <div className={`rounded-2xl border p-4 transition-all duration-200 hover:shadow-md ${style.card}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-rose-600 uppercase tracking-wider">{item.requiredDays} ngày</p>
            <p className="font-bold text-gray-900 mt-0.5">{item.milestoneName}</p>
            <p className="text-sm text-gray-600 mt-0.5">{item.rewardSummary}</p>
            {item.state === 'locked' && <p className="text-xs text-gray-400 mt-1.5">Còn {item.daysLeft} ngày nữa để mở khóa</p>}
            {item.state === 'claimed' && voucher && (
              <p className="text-xs text-emerald-700 mt-1.5 font-medium">
                Mã <span className="font-mono font-bold bg-emerald-100/80 px-2 py-0.5 rounded-md text-emerald-800">{voucher.code}</span>
                {voucher.expiresAt ? ` · HSD ${formatDate(voucher.expiresAt)}` : ''}
                {voucher.status !== 'available' ? ` · ${voucher.status === 'used' ? 'đã dùng' : 'hết hạn'}` : ''}
              </p>
            )}
            {item.state === 'claimed' && !voucher && item.reward?.claimedAt && (
              <p className="text-xs text-emerald-700 mt-1.5">
                Đã nhận lúc {formatDateTime(item.reward.claimedAt)}
                {item.rewardType === 'gift' ? (item.reward.fulfilledAt ? ` · shop đã trao quà ${formatDate(item.reward.fulfilledAt)}` : ' · shop sẽ liên hệ trao quà') : ''}
              </p>
            )}
            {item.state === 'achieved' && item.reward?.achievedAt && (
              <p className="text-xs text-rose-600 mt-1.5 font-medium flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 inline" /> Đạt lúc {formatDateTime(item.reward.achievedAt)}
              </p>
            )}
            {item.state === 'expired' && <p className="text-xs text-gray-400 mt-1.5">Phần thưởng chưa nhận khi cặp đôi kết thúc</p>}
          </div>
          {item.state === 'achieved' ? (
            <button
              type="button"
              onClick={() => onClaim(item.reward)}
              disabled={Boolean(claiming)}
              className="btn-primary px-4 py-2 text-sm inline-flex items-center gap-2 disabled:opacity-60 shadow-sm hover:shadow-md transition-transform active:scale-95"
            >
              {claiming === item.reward.rewardId ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gift className="w-4 h-4" />} Nhận quà
            </button>
          ) : (
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-gray-100 text-gray-600">{style.label}</span>
          )}
        </div>
      </div>
    </li>
  );
};

/**
 * Active couple: love-day counter ticking every second (useLoveCounter), progress to the next milestone and the
 * milestone timeline. Enhanced with romantic lighting, pulsating heart, and celebration badges.
 */
const ActiveCouple = ({ couple, onClaim, claiming, onRename, onLeave, onMilestoneReached }) => {
  const next = couple.nextMilestone;
  const toClaim = couple.timeline.filter((item) => item.state === 'achieved').length;
  const counter = useLoveCounter(couple.pairedAt, couple.serverNow);
  const reachedRef = useRef(null);
  const reachesAt = toDate(next?.reachesAt)?.getTime();
  const reached = Boolean(counter && reachesAt && counter.nowMs >= reachesAt);

  useEffect(() => {
    if (reached && next && reachedRef.current !== next.milestoneId) {
      reachedRef.current = next.milestoneId;
      onMilestoneReached?.(next);
    }
  }, [reached, next, onMilestoneReached]);

  const loveDays = counter?.days ?? couple.loveDays;
  const daysLeft = next ? Math.max(0, next.requiredDays - loveDays) : 0;
  const isMilestoneReached = daysLeft === 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-6 items-start">
      {/* Enhanced Romantic Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-rose-500 via-pink-500 to-purple-600 p-8 sm:p-9 text-white shadow-xl text-center border border-white/20">
        {/* Ambient Blurred Radial Orbs (Eliminating harsh square cutouts) */}
        <div className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full bg-rose-300/35 blur-3xl animate-pulse" />
        <div className="pointer-events-none absolute -bottom-20 -left-20 w-80 h-80 rounded-full bg-purple-400/35 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.18),transparent_70%)]" />

        {/* Floating Mini Hearts Background */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-30">
          <span className="absolute top-6 left-8 text-lg animate-bounce" style={{ animationDuration: '3.2s' }}>💖</span>
          <span className="absolute bottom-8 right-8 text-xl animate-bounce" style={{ animationDuration: '4.5s' }}>✨</span>
          <span className="absolute top-1/2 left-4 text-base animate-pulse">💕</span>
          <span className="absolute top-1/3 right-6 text-sm animate-pulse">🌸</span>
        </div>

        <div className="relative z-10">
          {/* Couple Names with Beating Heart */}
          <p className="flex items-center justify-center gap-2.5 text-lg sm:text-xl font-bold tracking-tight">
            <span>{couple.owner?.fullName}</span>
            <motion.span
              animate={{ scale: [1, 1.3, 1, 1.25, 1] }}
              transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
              className="inline-flex text-rose-200 drop-shadow-[0_0_10px_rgba(255,255,255,0.8)]"
              aria-hidden="true"
            >
              <Heart className="w-5 h-5 fill-white text-white" />
            </motion.span>
            <span>{couple.partner?.fullName}</span>
          </p>

          <p className="text-sm font-medium text-white/85 mt-1">“{couple.coupleName}”</p>

          {/* Love Days Headline */}
          <div className="my-5">
            <p className="text-xs uppercase tracking-widest font-semibold text-white/80">Đã yêu nhau</p>
            <p className="text-6xl sm:text-7xl font-black leading-none my-2 tracking-tight drop-shadow-md">
              {loveDays}
            </p>
            <p className="text-lg font-semibold tracking-wide text-white/95">ngày</p>
          </div>

          {/* Frosted Glass Live Ticking Clock Badge */}
          {counter && (
            <div className="inline-flex items-center gap-2 rounded-full bg-black/20 backdrop-blur-md px-4 py-1.5 text-sm font-semibold border border-white/25 shadow-inner" aria-live="off">
              <Clock className="w-4 h-4 text-pink-200 animate-spin" style={{ animationDuration: '8s' }} />
              <span className="tabular-nums font-mono text-white tracking-wide">
                {pad(counter.hours)} giờ {pad(counter.minutes)} phút {pad(counter.seconds)} giây
              </span>
            </div>
          )}

          <p className="mt-4 text-xs sm:text-sm text-white/85">
            Bên nhau từ {formatDateTime(couple.pairedAt, { seconds: false })}
          </p>

          <div className="mt-3 flex items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 backdrop-blur-sm border border-white/25 px-3.5 py-1 text-xs font-medium text-white shadow-sm">
              <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" /> {couple.sharedPoints ?? 0} điểm chung
            </span>
          </div>

          <div className="mt-6 flex justify-center gap-2.5">
            <button
              type="button"
              onClick={onRename}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/20 backdrop-blur-sm px-3.5 py-2 text-xs font-semibold text-white border border-white/25 hover:bg-white/30 transition active:scale-95 shadow-sm"
            >
              <Pencil className="w-3.5 h-3.5" /> Đổi tên
            </button>
            <button
              type="button"
              onClick={onLeave}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 backdrop-blur-sm px-3.5 py-2 text-xs font-semibold text-white/90 border border-white/15 hover:bg-white/20 transition active:scale-95 shadow-sm"
            >
              <LogOut className="w-3.5 h-3.5" /> Rời cặp đôi
            </button>
          </div>
        </div>
      </section>

      {/* Next Milestone & Timeline Journey */}
      <div className="space-y-6 min-w-0">
        {next ? (
          <section className="bg-white rounded-3xl border border-rose-100 p-6 shadow-sm hover:shadow-md transition">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-rose-50 text-rose-500"><Gift className="w-5 h-5" /></span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-rose-500">Cột mốc tiếp theo</p>
                  <p className="font-bold text-gray-900">{next.milestoneName}</p>
                </div>
              </div>
              <span className="text-sm font-semibold text-gray-500 whitespace-nowrap bg-gray-50 border border-gray-100 px-2.5 py-1 rounded-lg">
                {next.requiredDays} ngày
              </span>
            </div>

            <div
              className="h-3 rounded-full bg-rose-100/70 overflow-hidden"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={next.progressPercent}
              aria-label="Tiến độ tới cột mốc tiếp theo"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-rose-500 via-pink-500 to-purple-500 transition-all duration-500 shadow-sm"
                style={{ width: `${Math.min(100, Math.max(0, next.progressPercent))}%` }}
              />
            </div>

            {isMilestoneReached ? (
              <div className="mt-4 p-3 rounded-2xl bg-gradient-to-r from-amber-50 to-rose-50 border border-amber-200/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <PartyPopper className="w-5 h-5 text-amber-600 shrink-0" />
                  <p className="text-sm font-semibold text-amber-900 truncate">
                    Đã hoàn thành cột mốc! Bạn có thể nhận phần quà ngay.
                  </p>
                </div>
                {couple.timeline.some((t) => t.milestoneId === next.milestoneId && t.state === 'achieved') && (
                  <button
                    type="button"
                    onClick={() => {
                      const item = couple.timeline.find((t) => t.milestoneId === next.milestoneId);
                      if (item?.reward) onClaim(item.reward);
                    }}
                    disabled={Boolean(claiming)}
                    className="btn-primary px-3.5 py-1.5 text-xs whitespace-nowrap inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <Gift className="w-3.5 h-3.5" /> Nhận ngay
                  </button>
                )}
              </div>
            ) : (
              <p className="text-sm text-gray-600 mt-3 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-rose-500 shrink-0" />
                <span>
                  Còn <strong className="text-rose-600 font-bold">{daysLeft}</strong> ngày để nhận {next.rewardSummary}
                  {next.reachesAt && <span className="text-gray-400"> · dự kiến {formatDateTime(next.reachesAt, { seconds: false })}</span>}
                </span>
              </p>
            )}
          </section>
        ) : couple.timeline.length > 0 && (
          <p className="text-center text-sm text-gray-500 py-3">Hai bạn đã đạt tất cả cột mốc hiện có. Shop sẽ sớm có thêm quà mới!</p>
        )}

        {couple.timeline.length > 0 && (
          <section className="bg-white rounded-3xl border border-rose-100 p-6 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-lg font-bold text-gray-900">Hành trình cột mốc</h2>
              {toClaim > 0 && (
                <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-1 rounded-full animate-pulse">
                  {toClaim} phần quà chờ nhận!
                </span>
              )}
            </div>
            <ol className="relative space-y-4 before:absolute before:left-[17px] before:top-4 before:bottom-4 before:w-0.5 before:bg-rose-100">
              {couple.timeline.map((item) => (
                <TimelineItem key={item.milestoneId} item={item} onClaim={onClaim} claiming={claiming} />
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
};

export default ActiveCouple;
