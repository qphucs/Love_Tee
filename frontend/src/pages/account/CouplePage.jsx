import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { CalendarHeart, Gift, Heart, Sparkles, Ticket } from 'lucide-react';
import { Card, Skeleton } from '../../components/ui';
import ErrorState from '../../components/shared/ErrorState';
import CoupleSetup from '../loveday/CoupleSetup';
import PendingCouple from '../loveday/PendingCouple';
import CoupleProfileEditor from '../loveday/CoupleProfileEditor';
import useAuth from '../../hooks/useAuth';
import useCoupleActions from '../../hooks/useCoupleActions';
import coupleApi from '../../services/coupleApi';
import { formatDate } from '../../utils/formatDate';

const STATE_TEXT = {
  single: 'Gửi ID LoveTee cho người ấy, hoặc nhập ID của người ấy để mời ghép đôi.',
  invited: 'Lời mời của bạn đang chờ người ấy trả lời.',
  received: 'Có người đang chờ bạn trả lời lời mời ghép đôi.',
  active: 'Hai bạn đang đếm ngày yêu cùng LoveTee.',
};

/** Active couple: who, how many days, next milestone and the editable profile. */
const ActiveSummary = ({ couple, userId }) => {
  const reduceMotion = useReducedMotion();
  const partner = couple.owner?.customerId === userId ? couple.partner : couple.owner;
  const next = couple.nextMilestone;
  return (
    <motion.section initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-50 via-white to-pinky-50 border border-primary-100 p-6 sm:p-8">
      <Heart className="absolute -right-6 -top-6 w-36 h-36 text-primary-100 fill-primary-50" aria-hidden="true" />
      <p className="relative text-sm font-semibold text-primary-700">“{couple.coupleName}”</p>
      <p className="relative mt-1 text-warm-700">Bạn và <strong className="text-warm-900">{partner?.fullName || 'người ấy'}</strong></p>
      <p className="relative mt-4 flex items-baseline gap-2">
        <span className="text-5xl sm:text-6xl font-bold text-warm-900 tabular-nums">{couple.loveDays}</span>
        <span className="text-lg font-semibold text-primary-700">ngày bên nhau</span>
      </p>
      <p className="relative mt-1 text-sm text-warm-500 inline-flex items-center gap-1">
        <CalendarHeart className="w-4 h-4" /> Từ {formatDate(couple.anniversaryDate || couple.pairedAt)}
      </p>

      {next && (
        <div className="relative mt-6 rounded-2xl bg-white/80 border border-primary-100 p-4">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-semibold text-warm-900 inline-flex items-center gap-1.5"><Gift className="w-4 h-4 text-primary-500" /> {next.milestoneName}</span>
            <span className="text-warm-600">còn {next.daysLeft} ngày</span>
          </div>
          <div className="mt-2 h-2 rounded-full bg-primary-100 overflow-hidden" role="progressbar" aria-valuenow={next.progressPercent}
            aria-valuemin={0} aria-valuemax={100} aria-label={`Tiến độ tới mốc ${next.requiredDays} ngày`}>
            <div className="h-full rounded-full bg-primary-500" style={{ width: `${next.progressPercent}%` }} />
          </div>
          <p className="mt-2 text-xs text-warm-500">Quà: {next.rewardSummary}</p>
        </div>
      )}

      <div className="relative mt-6 flex flex-wrap gap-3">
        <Link to="/loveday" className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-primary-600 text-white font-semibold hover:bg-primary-700 transition">
          <Sparkles className="w-5 h-5" /> Mở Love Day
        </Link>
        <Link to="/me/vouchers" className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-white border border-warm-200 text-warm-800 font-semibold hover:border-primary-200 transition">
          <Ticket className="w-5 h-5" /> Voucher cặp đôi
        </Link>
      </div>
      <p className="relative mt-3 text-xs text-warm-500">Nhận quà cột mốc, đổi tên cặp đôi hoặc rời cặp đôi ở trang Love Day.</p>
    </motion.section>
  );
};

/** /me/couple — "Hồ sơ couple" in one of four states: single, invited (sent), received, active. */
const CouplePage = () => {
  const { user, refreshUser } = useAuth();
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setSummary(await coupleApi.summary());
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const { busy, invite, resend, cancelInvitation, accept, decline } = useCoupleActions(load);

  if (error) return <ErrorState title="Không tải được Hồ sơ couple" message={error.message} onRetry={load} />;
  if (!summary) return <Card padding="md"><Skeleton height="240px" /></Card>;

  const { state, couple } = summary;
  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-2xl font-bold text-warm-900">Hồ sơ couple</h2>
        <p className="text-sm text-warm-600 mt-1">{STATE_TEXT[state]}</p>
      </header>

      {state === 'active' && (
        <>
          <ActiveSummary couple={couple} userId={user?.customerId} />
          <CoupleProfileEditor couple={couple} onUpdated={load} />
        </>
      )}
      {state === 'invited' && (
        <PendingCouple couple={couple} busy={busy}
          onCancel={() => cancelInvitation(couple.coupleId)} onResend={resend(couple.coupleId)} />
      )}
      {(state === 'single' || state === 'received') && (
        <CoupleSetup invitations={summary.invitations} busy={busy} myLoveId={summary.myLoveId}
          loveIdChangesLeft={summary.loveIdChangesLeftToday}
          onLoveIdChanged={(loveId, left) => {
            setSummary((current) => ({ ...current, myLoveId: loveId, loveIdChangesLeftToday: left }));
            refreshUser().catch(() => {});
          }}
          onCreate={invite} onAccept={accept} onDecline={decline} />
      )}
    </div>
  );
};

export default CouplePage;
