import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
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
import CoupleLeaderboard from './loveday/CoupleLeaderboard';
import PageContainer from '../components/layout/PageContainer';
import PageHero from '../components/layout/PageHero';

const Hero = ({ title, subtitle }) => (
  <PageHero eyebrow="Love Day" title={title} description={subtitle} />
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
      <div className="min-h-screen pb-16">
        <Hero title="Love Day - Đếm ngày yêu, nhận quà cột mốc"
          subtitle="Tạo hồ sơ cặp đôi cùng người ấy, LoveTee đếm từng ngày bên nhau và tặng voucher, điểm thưởng ở mỗi cột mốc." />
        <PageContainer className="space-y-6 pt-10">
          {error ? <ErrorState title="Không tải được cột mốc" message={error.message} onRetry={load} /> : <MilestoneList milestones={milestones} columns="sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" />}
          <div className="text-center">
            {isAuthenticated ? (
              <p className="text-sm text-gray-500">Love Day dành cho tài khoản khách hàng.</p>
            ) : (
              <Link to="/login?redirect=%2Floveday" className="pill-red">
                Đăng nhập để bắt đầu <span className="pill-arrow"><Heart className="h-4 w-4" /></span>
              </Link>
            )}
          </div>
        </PageContainer>
      </div>
    );
  }

  const status = couple?.status;
  return (
    <div className="min-h-screen pb-16">
      <Hero title="Love Day" subtitle={status === 'active'
        ? 'Đếm từng ngày bên nhau, nhận quà ở mỗi cột mốc.'
        : 'Mời người ấy ghép đôi để bắt đầu đếm ngày yêu và nhận quà ở mỗi cột mốc.'} />
      <PageContainer className="space-y-6 pt-10">
        {error ? (
          <ErrorState title="Không tải được Love Day" message={error.message} onRetry={load} />
        ) : status === 'active' ? (
          <ActiveCouple couple={couple} claiming={busy} onClaim={claim} onMilestoneReached={milestoneReached}
            onProfileChanged={load}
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
        <CoupleLeaderboard />
        {status === 'active' && (
          <p className="text-center text-sm text-gray-500">
            <Gift className="inline w-4 h-4 text-primary-500" /> Voucher nhận được nằm trong <Link to="/me/vouchers" className="text-primary-600 font-medium hover:underline">Ví voucher</Link>, dùng chung cho cả hai.
          </p>
        )}
      </PageContainer>

      <ClaimResultModal result={claimResult} onClose={() => setClaimResult(null)} />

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
