import { useEffect, useRef } from 'react';
import { CheckCircle2, Gift, Heart, Loader2, Lock, LogOut, Pencil, Star, XCircle } from 'lucide-react';
import { formatDate, formatDateTime, toDate } from '../../utils/formatDate';
import { REWARD_ICONS } from '../../utils/loveRewardOptions';
import useLoveCounter from '../../hooks/useLoveCounter';
import CoupleProfileEditor from './CoupleProfileEditor';
import LoveStreakCard from './LoveStreakCard';
import LoveStreakReminderBanner from './LoveStreakReminderBanner';
import LoveStreakCalendarDashboard from './LoveStreakCalendarDashboard';

const pad = (value) => String(value).padStart(2, '0');

const STATE_STYLE = {
  claimed: { dot: 'bg-emerald-500 text-white', card: 'border-emerald-100 bg-emerald-50/50', label: 'Đã nhận' },
  achieved: { dot: 'bg-primary-500 text-white ring-4 ring-primary-100', card: 'border-primary-300 bg-white shadow-md', label: 'Chờ nhận' },
  expired: { dot: 'bg-gray-300 text-white', card: 'border-gray-100 bg-gray-50', label: 'Hết hiệu lực' },
  locked: { dot: 'bg-white text-gray-400 border border-gray-200', card: 'border-gray-100 bg-white', label: 'Chưa đạt' },
};

/** Timeline step: claimed (voucher code + expiry), achieved (claim button), expired, locked (days left). */
const TimelineItem = ({ item, onClaim, claiming }) => {
  const style = STATE_STYLE[item.state] || STATE_STYLE.locked;
  const Icon = item.state === 'claimed' ? CheckCircle2 : item.state === 'locked' ? Lock
    : item.state === 'expired' ? XCircle : REWARD_ICONS[item.rewardType] || Gift;
  const voucher = item.reward?.customerVoucher;
  return (
    <li className="relative pl-12">
      <span className={`absolute left-0 top-3 w-9 h-9 rounded-full flex items-center justify-center ${style.dot}`}>
        <Icon className="w-4 h-4" />
      </span>
      <div className={`rounded-2xl border p-4 ${style.card}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-primary-600">{item.requiredDays} ngày</p>
            <p className="font-semibold text-gray-900">{item.milestoneName}</p>
            <p className="text-sm text-gray-600">{item.rewardSummary}</p>
            {item.state === 'locked' && <p className="text-xs text-gray-400 mt-1">Còn {item.daysLeft} ngày nữa</p>}
            {item.state === 'claimed' && voucher && (
              <p className="text-xs text-emerald-700 mt-1">
                Mã <span className="font-mono font-bold">{voucher.label || voucher.code}</span>
                {voucher.expiresAt ? ` · HSD ${formatDate(voucher.expiresAt)}` : ''}
                {voucher.status !== 'available' ? ` · ${voucher.status === 'used' ? 'đã dùng' : 'hết hạn'}` : ''}
              </p>
            )}
            {item.state === 'claimed' && !voucher && item.reward?.claimedAt && (
              <p className="text-xs text-emerald-700 mt-1">
                Đã nhận lúc {formatDateTime(item.reward.claimedAt)}
                {item.rewardType === 'gift' ? (item.reward.fulfilledAt ? ` · shop đã trao quà ${formatDate(item.reward.fulfilledAt)}` : ' · shop sẽ liên hệ trao quà') : ''}
              </p>
            )}
            {item.state === 'achieved' && item.reward?.achievedAt && (
              <p className="text-xs text-primary-600 mt-1">Đạt lúc {formatDateTime(item.reward.achievedAt)}</p>
            )}
            {item.state === 'expired' && <p className="text-xs text-gray-400 mt-1">Phần thưởng chưa nhận khi cặp đôi kết thúc</p>}
          </div>
          {item.state === 'achieved' ? (
            <button type="button" onClick={() => onClaim(item.reward)} disabled={Boolean(claiming)}
              className="btn-primary px-4 py-2 text-sm inline-flex items-center gap-2 disabled:opacity-60">
              {claiming === item.reward.rewardId ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gift className="w-4 h-4" />} Nhận quà
            </button>
          ) : (
            <span className="text-xs font-medium text-gray-500">{style.label}</span>
          )}
        </div>
      </div>
    </li>
  );
};

/**
 * Active couple: love-day counter ticking every second (useLoveCounter), progress to the next milestone and the
 * milestone timeline. When the counter reaches the next milestone, onMilestoneReached is called once for it.
 */
const ActiveCouple = ({
  couple,
  onClaim,
  claiming,
  onRename,
  onLeave,
  onMilestoneReached,
  onProfileChanged,
  onHeartCheckIn,
  onReviveStreak,
  streakBusy,
}) => {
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
  return (
    <div className="space-y-6">
      <CoupleProfileEditor couple={couple} onUpdated={onProfileChanged} />
      <LoveStreakReminderBanner streak={couple.streak} onHeartClick={onHeartCheckIn} />
      <LoveStreakCard
        couple={couple}
        streak={couple.streak}
        busyAction={streakBusy}
        onHeartCheckIn={onHeartCheckIn}
        onReviveStreak={onReviveStreak}
      />
      <LoveStreakCalendarDashboard couple={couple} streak={couple.streak} />
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-6 items-start">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-500 via-pinky-300 to-purple-300 p-8 text-white shadow-lg text-center">
        <div className="absolute -top-10 -right-10 w-40 h-40 rounded-full bg-white/10" />
        <div className="absolute -bottom-12 -left-8 w-44 h-44 rounded-full bg-white/10" />
        <div className="relative">
          <p className="flex items-center justify-center gap-2 text-lg font-semibold">
            <span>{couple.owner?.fullName}</span>
            <Heart className="w-5 h-5 fill-white" />
            <span>{couple.partner?.fullName}</span>
          </p>
          <p className="text-sm text-white/80">“{couple.coupleName}”</p>
          <p className="mt-6 text-sm uppercase tracking-widest text-white/80">Đã yêu nhau</p>
          <p className="text-6xl sm:text-7xl font-extrabold leading-none my-2">{loveDays}</p>
          <p className="text-lg font-semibold">ngày</p>
          {counter && (
            <p className="mt-1 text-base font-semibold tabular-nums" aria-live="off">
              {pad(counter.hours)} giờ {pad(counter.minutes)} phút {pad(counter.seconds)} giây
            </p>
          )}
          <p className="mt-4 text-sm text-white/90">Bên nhau từ {formatDateTime(couple.pairedAt, { seconds: false })}</p>
          {couple.anniversaryDate && <p className="mt-1 text-xs text-white/80">Ngày bắt đầu yêu: {formatDate(couple.anniversaryDate)}</p>}
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-sm">
            <Star className="w-4 h-4" /> {couple.sharedPoints ?? 0} điểm chung
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button type="button" onClick={onRename} className="inline-flex items-center gap-1.5 rounded-xl bg-white/20 px-3 py-1.5 text-sm hover:bg-white/30">
              <Pencil className="w-3.5 h-3.5" /> Đổi tên
            </button>
            <button type="button" onClick={onLeave} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20">
              <LogOut className="w-3.5 h-3.5" /> Rời cặp đôi
            </button>
          </div>
        </div>
      </section>

      <div className="space-y-6 min-w-0">
      {next ? (
        <section className="bg-white rounded-3xl border border-pink-100 p-6 shadow-sm">
          <div className="flex items-end justify-between gap-3 mb-2">
            <p className="font-semibold text-gray-900">Cột mốc tiếp theo: {next.milestoneName}</p>
            <p className="text-sm text-gray-500 whitespace-nowrap">{next.requiredDays} ngày</p>
          </div>
          <div className="h-3 rounded-full bg-pinky-100 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={next.progressPercent} aria-label="Tiến độ tới cột mốc tiếp theo">
            <div className="h-full rounded-full bg-gradient-to-r from-primary-400 to-primary-600" style={{ width: `${next.progressPercent}%` }} />
          </div>
          <p className="text-sm text-gray-600 mt-2">
            Còn <strong>{daysLeft}</strong> ngày để nhận {next.rewardSummary}
            {next.reachesAt && <span className="text-gray-400"> · đạt lúc {formatDateTime(next.reachesAt, { seconds: false })}</span>}
          </p>
        </section>
      ) : couple.timeline.length > 0 && (
        <p className="text-center text-sm text-gray-500">Hai bạn đã đạt tất cả cột mốc hiện có. Shop sẽ sớm có thêm quà mới!</p>
      )}

      {couple.timeline.length > 0 && (
        <section className="bg-white rounded-3xl border border-pink-100 p-6 shadow-sm">
          <h2 className="text-lg font-bold text-gray-900 mb-1">Hành trình cột mốc</h2>
          {toClaim > 0 && <p className="text-sm text-primary-600 mb-4">Bạn có {toClaim} phần quà đang chờ nhận!</p>}
          <ol className="relative space-y-4 before:absolute before:left-[17px] before:top-4 before:bottom-4 before:w-0.5 before:bg-pinky-100">
            {couple.timeline.map((item) => (
              <TimelineItem key={item.milestoneId} item={item} onClaim={onClaim} claiming={claiming} />
            ))}
          </ol>
        </section>
      )}
      </div>
      </div>
    </div>
  );
};

export default ActiveCouple;
