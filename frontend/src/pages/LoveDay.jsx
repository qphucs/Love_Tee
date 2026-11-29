import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Gift, Heart, Loader2 } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import coupleApi from '../services/coupleApi';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import Modal from '../components/ui/Modal';
import useCoupleActions from '../hooks/useCoupleActions';
import useToast from '../hooks/useToast';
import useUnsavedChanges from '../hooks/useUnsavedChanges';
import MilestoneList from './loveday/MilestoneList';
import CoupleSetup from './loveday/CoupleSetup';
import PendingCouple from './loveday/PendingCouple';
import ActiveCouple from './loveday/ActiveCouple';
import ClaimResultModal from './loveday/ClaimResultModal';
import StreakMilestoneCelebrationModal from './loveday/StreakMilestoneCelebrationModal';
import PageContainer from '../components/layout/PageContainer';

const Hero = ({ title, subtitle }) => (
  <div className="relative bg-gradient-to-b from-pinky-100 to-lavender-50 pt-14 pb-10 overflow-hidden">
    <div className="absolute top-10 left-10 w-32 h-32 bg-primary-200 rounded-full blur-3xl opacity-30" />
    <div className="absolute top-20 right-20 w-48 h-48 bg-purple-200 rounded-full blur-3xl opacity-30" />
    <PageContainer className="relative text-center">
      <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 2 }}
        className="mx-auto w-16 h-16 bg-white rounded-full shadow-lg flex items-center justify-center mb-5">
        <Heart className="w-8 h-8 text-primary-500 fill-primary-500" />
      </motion.div>
      <h1 className="text-3xl sm:text-4xl font-bold text-gray-900">{title}</h1>
      <p className="mt-3 text-gray-600 max-w-3xl mx-auto">{subtitle}</p>
    </PageContainer>
  </div>
);

/** /loveday — invitations, love-day counter and milestone rewards (Love Day). */
const LoveDay = () => {
  const { initializing, isAuthenticated, canShop, refreshUser } = useAuth();
  const [milestones, setMilestones] = useState([]);
  const [couple, setCouple] = useState(null);
  const [invitations, setInvitations] = useState([]);
  // own ID LoveTee (given to the partner) and how many times it can still be changed today
  const [myId, setMyId] = useState({ loveId: null, changesLeft: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [claimResult, setClaimResult] = useState(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [streakBusy, setStreakBusy] = useState(null);
  const [celebrationMilestone, setCelebrationMilestone] = useState(null);
  const toast = useToast();
  const { guardClose, release } = useUnsavedChanges(renameOpen && newName.trim() !== (couple?.coupleName || ''));
  const closeRename = guardClose(() => setRenameOpen(false));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const publicMilestones = await coupleApi.getMilestones();
      setMilestones(publicMilestones);
      if (canShop) {
        const summary = await coupleApi.summary();
        setCouple(summary.couple);
        setInvitations(summary.invitations || []);
        setMyId({ loveId: summary.myLoveId, changesLeft: summary.loveIdChangesLeftToday });
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [canShop]);

  useEffect(() => {
    if (!initializing) load();
  }, [initializing, load]);

  const { busy, setBusy, run, confirmAndRun, invite, resend, cancelInvitation, accept, decline } = useCoupleActions(load);

  const claim = async (reward) => {
    setBusy(reward.rewardId);
    try {
      setClaimResult(await coupleApi.claimReward(reward.rewardId));
      await load();
    } catch {
      await load();
    } finally {
      setBusy(null);
    }
  };

  /** The counter reached the next milestone: grant it now (idempotent on the server), reload and congratulate. */
  const coupleId = couple?.coupleId;
  const milestoneReached = useCallback(async (milestone) => {
    try {
      await coupleApi.checkMilestones(coupleId);
    } catch {
      // the every-minute job grants it anyway; the reload below shows the current state
    }
    await load();
    toast.success(`Hai bạn vừa đạt mốc ${milestone.requiredDays} ngày (${milestone.milestoneName})! Bấm "Nhận quà" để nhận ${milestone.rewardSummary}.`,
      { duration: 8000 });
  }, [coupleId, load, toast]);

  const handleHeartCheckIn = useCallback(async (note = '') => {
    if (!coupleId) return;
    const prevCount = couple?.streak?.count || 0;
    setStreakBusy('heart');
    try {
      const res = await coupleApi.heartCheckIn(coupleId, note);
      if (res?.couple) {
        setCouple(res.couple);
        const newCount = res.state?.count || res.couple?.streak?.count || 0;
        const reachedMilestone = checkStreakMilestoneReached(newCount, prevCount);
        if (reachedMilestone) {
          setCelebrationMilestone(reachedMilestone);
        }
      }
      if (res?.justCompletedToday) {
        toast.success(`Cả hai đã gửi tim hôm nay! Chuỗi yêu tăng lên ${res.state?.count ?? ''} ngày.`);
      } else if (res?.alreadyCheckedToday) {
        toast.info('Hôm nay bạn đã gửi tim cho người ấy rồi.');
      } else {
        toast.success('Đã thả tim cho người ấy! Chờ người ấy gửi lại để giữ chuỗi hôm nay.');
      }
    } catch {
      await load();
    } finally {
      setStreakBusy(null);
    }
  }, [coupleId, couple?.streak?.count, load, toast]);

  const handleReviveStreak = useCallback(async () => {
    if (!coupleId) return;
    setStreakBusy('revive');
    try {
      const res = await coupleApi.reviveStreak(coupleId);
      if (res?.couple) setCouple(res.couple);
      toast.success(`Đã hồi sinh chuỗi ${res?.restoredCount ?? ''} ngày! Còn ${res?.revivesRemaining ?? 0}/5 lượt hồi sinh.`);
    } catch {
      await load();
    } finally {
      setStreakBusy(null);
    }
  }, [coupleId, load, toast]);

  const rename = async () => {
    if (!newName.trim()) return;
    const done = await run('rename', () => coupleApi.rename(couple.coupleId, newName.trim()), 'Đã đổi tên cặp đôi');
    if (done) {
      release();
      setRenameOpen(false);
    }
  };

  const leave = () => confirmAndRun({
    title: 'Rời cặp đôi?',
    message: `Bạn sẽ rời cặp đôi "${couple.coupleName || 'của hai bạn'}".`,
    details: [
      'Bộ đếm ngày yêu dừng lại; quà cột mốc chưa nhận hết hiệu lực.',
      'Người ấy sẽ nhận được thông báo.',
      'Voucher đã nhận chỉ còn dùng được với người đã bấm nhận.',
      'Nếu ghép đôi lại, kể cả với người ấy, ngày yêu sẽ đếm lại từ đầu.',
    ],
    confirmText: 'Rời cặp đôi',
    tone: 'danger',
  }, () => coupleApi.leave(couple.coupleId), 'Bạn đã rời cặp đôi');

  if (initializing || (loading && !milestones.length && !error)) return <Loading text="Đang tải Love Day..." />;

  if (!isAuthenticated || !canShop) {
    return (
      <div className="bg-lavender-50 min-h-screen pb-16">
        <Hero title="Love Day - Đếm ngày yêu, nhận quà cột mốc"
          subtitle="Tạo hồ sơ cặp đôi cùng người ấy, LoveTee đếm từng ngày bên nhau và tặng voucher, điểm thưởng ở mỗi cột mốc." />
        <PageContainer className="space-y-6">
          {error ? <ErrorState title="Không tải được cột mốc" message={error.message} onRetry={load} /> : <MilestoneList milestones={milestones} columns="sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" />}
          <div className="text-center">
            {isAuthenticated ? (
              <p className="text-sm text-gray-500">Love Day dành cho tài khoản khách hàng.</p>
            ) : (
              <Link to="/login?redirect=%2Floveday" className="btn-primary px-8 py-3 inline-flex items-center gap-2">
                <Heart className="w-4 h-4" /> Đăng nhập để bắt đầu
              </Link>
            )}
          </div>
        </PageContainer>
      </div>
    );
  }

  const status = couple?.status;
  return (
    <div className="bg-lavender-50 min-h-screen pb-16">
      {status !== 'active' && (
        <Hero title="Love Day" subtitle="Mời người ấy ghép đôi để bắt đầu đếm ngày yêu và nhận quà ở mỗi cột mốc." />
      )}
      <PageContainer className={`space-y-6 ${status === 'active' ? 'pt-10' : ''}`}>
        {error ? (
          <ErrorState title="Không tải được Love Day" message={error.message} onRetry={load} />
        ) : status === 'active' ? (
          <ActiveCouple couple={couple} claiming={busy} onClaim={claim} onMilestoneReached={milestoneReached}
            onProfileChanged={load}
            onHeartCheckIn={handleHeartCheckIn}
            onReviveStreak={handleReviveStreak}
            streakBusy={streakBusy}
            onRename={() => { setNewName(couple.coupleName || ''); setRenameOpen(true); }}
            onLeave={leave} />
        ) : status === 'pending' ? (
          <>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
              <PendingCouple couple={couple} busy={busy}
                onCancel={() => cancelInvitation(couple.coupleId)} onResend={resend(couple.coupleId)} />
              <MilestoneList milestones={milestones} columns="sm:grid-cols-2" />
            </div>
          </>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            <CoupleSetup invitations={invitations} busy={busy} myLoveId={myId.loveId} loveIdChangesLeft={myId.changesLeft}
              onLoveIdChanged={(loveId, changesLeft) => { setMyId({ loveId, changesLeft }); refreshUser().catch(() => {}); }}
              onCreate={invite}
              onAccept={accept}
              onDecline={decline} />
            <MilestoneList milestones={milestones} columns="sm:grid-cols-2" />
          </div>
        )}
        {status === 'active' && (
          <p className="text-center text-sm text-gray-500">
            <Gift className="inline w-4 h-4 text-primary-500" /> Voucher nhận được nằm trong <Link to="/me/vouchers" className="text-primary-600 font-medium hover:underline">Ví voucher</Link>, dùng chung cho cả hai.
          </p>
        )}
      </PageContainer>

      <ClaimResultModal result={claimResult} onClose={() => setClaimResult(null)} />
      <StreakMilestoneCelebrationModal
        milestoneDays={celebrationMilestone}
        currentStreak={couple?.streak?.count || 0}
        onClose={() => setCelebrationMilestone(null)}
      />

      <Modal open={renameOpen} title="Đổi tên cặp đôi" size="sm" onClose={closeRename} closeDisabled={busy === 'rename'}
        footer={(
          <>
            <button type="button" onClick={closeRename} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Hủy</button>
            <button type="button" onClick={rename} disabled={busy === 'rename' || !newName.trim()}
              className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
              {busy === 'rename' && <Loader2 className="w-4 h-4 animate-spin" />} Lưu
            </button>
          </>
        )}>
        <label htmlFor="renameCouple" className="block text-sm text-gray-600 mb-2">Tên cặp đôi</label>
        <input id="renameCouple" value={newName} maxLength={50} onChange={(event) => setNewName(event.target.value)} className="input-field py-2" />
        <p className="text-xs text-gray-400 mt-2">Cả hai bạn đều đổi được tên. Ngày yêu tính từ lúc ghép đôi; ngày bắt đầu yêu ghi trên hồ sơ chỉnh trong Hồ sơ cặp đôi.</p>
      </Modal>
    </div>
  );
};

export default LoveDay;
