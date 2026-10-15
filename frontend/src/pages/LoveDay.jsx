import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Gift, Heart, Loader2 } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import coupleApi from '../services/coupleApi';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import Modal from '../components/ui/Modal';
import useConfirm from '../hooks/useConfirm';
import useToast from '../hooks/useToast';
import useUnsavedChanges from '../hooks/useUnsavedChanges';
import MilestoneList from './loveday/MilestoneList';
import CoupleSetup from './loveday/CoupleSetup';
import PendingCouple from './loveday/PendingCouple';
import ActiveCouple from './loveday/ActiveCouple';
import ClaimResultModal from './loveday/ClaimResultModal';

const Hero = ({ title, subtitle }) => (
  <div className="relative bg-gradient-to-b from-pinky-100 to-lavender-50 pt-14 pb-10 overflow-hidden">
    <div className="absolute top-10 left-10 w-32 h-32 bg-primary-200 rounded-full blur-3xl opacity-30" />
    <div className="absolute top-20 right-20 w-48 h-48 bg-purple-200 rounded-full blur-3xl opacity-30" />
    <div className="relative max-w-3xl mx-auto px-4 text-center">
      <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 2 }}
        className="mx-auto w-16 h-16 bg-white rounded-full shadow-lg flex items-center justify-center mb-5">
        <Heart className="w-8 h-8 text-primary-500 fill-primary-500" />
      </motion.div>
      <h1 className="text-3xl sm:text-4xl font-bold text-gray-900">{title}</h1>
      <p className="mt-3 text-gray-600">{subtitle}</p>
    </div>
  </div>
);

/** /loveday — invitations, love-day counter and milestone rewards (Love Day). */
const LoveDay = () => {
  const { initializing, isAuthenticated, isCustomer, user } = useAuth();
  const [milestones, setMilestones] = useState([]);
  const [couple, setCouple] = useState(null);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [claimResult, setClaimResult] = useState(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const confirm = useConfirm();
  const toast = useToast();
  const { guardClose, release } = useUnsavedChanges(renameOpen && newName.trim() !== (couple?.coupleName || ''));
  const closeRename = guardClose(() => setRenameOpen(false));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const publicMilestones = await coupleApi.getMilestones();
      setMilestones(publicMilestones);
      if (isCustomer) {
        const [mine, received] = await Promise.all([coupleApi.getMyCouple(), coupleApi.getMyInvitations()]);
        setCouple(mine);
        setInvitations(received);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [isCustomer]);

  useEffect(() => {
    if (!initializing) load();
  }, [initializing, load]);

  /** Runs an action, shows its result as a toast and reloads; returns true on success. */
  const run = async (key, action, successText) => {
    setBusy(key);
    try {
      const result = await action();
      toast.success(result?.message || successText);
      await load();
      return true;
    } catch (err) {
      // apiClient showed the error
      if (err.status === 404 || err.status === 409) await load();
      return false;
    } finally {
      setBusy(null);
    }
  };

  /** The same, after the confirmation box (the action runs inside the box: spinner, error kept in the box). */
  const confirmAndRun = async (options, action, successText) => {
    let result = null;
    const ok = await confirm({
      ...options,
      onConfirm: async () => {
        try {
          result = await action();
        } catch (err) {
          if (err.status === 404 || err.status === 409) load();
          throw err;
        }
      },
    });
    if (!ok) return false;
    toast.success(result?.message || successText);
    await load();
    return true;
  };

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

  const cancelInvitation = () => confirmAndRun({
    title: 'Huỷ lời mời ghép đôi?',
    message: 'Lời mời đang chờ người ấy chấp nhận sẽ bị huỷ. Bạn có thể mời lại sau.',
    confirmText: 'Huỷ lời mời',
    cancelText: 'Giữ lời mời',
    tone: 'danger',
  }, () => coupleApi.cancelInvitation(couple.coupleId), 'Đã huỷ lời mời');

  const declineInvitation = (invitation) => confirmAndRun({
    title: 'Từ chối lời mời ghép đôi?',
    message: `Lời mời${invitation.inviterName ? ` của ${invitation.inviterName}` : ''}${invitation.coupleName ? ` (${invitation.coupleName})` : ''} sẽ bị từ chối.`,
    confirmText: 'Từ chối',
    tone: 'danger',
  }, () => coupleApi.decline(invitation.coupleId), 'Đã từ chối lời mời');

  if (initializing || (loading && !milestones.length && !error)) return <Loading text="Đang tải Love Day..." />;

  if (!isAuthenticated || !isCustomer) {
    return (
      <div className="bg-lavender-50 min-h-screen pb-16">
        <Hero title="Love Day - Đếm ngày yêu, nhận quà cột mốc"
          subtitle="Tạo hồ sơ cặp đôi cùng người ấy, LoveTee đếm từng ngày bên nhau và tặng voucher, điểm thưởng ở mỗi cột mốc." />
        <div className="max-w-4xl mx-auto px-4 space-y-6">
          {error ? <ErrorState title="Không tải được cột mốc" message={error.message} onRetry={load} /> : <MilestoneList milestones={milestones} />}
          <div className="text-center">
            {isAuthenticated ? (
              <p className="text-sm text-gray-500">Love Day dành cho tài khoản khách hàng.</p>
            ) : (
              <Link to="/login?redirect=%2Floveday" className="btn-primary px-8 py-3 inline-flex items-center gap-2">
                <Heart className="w-4 h-4" /> Đăng nhập để bắt đầu
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  const status = couple?.status;
  return (
    <div className="bg-lavender-50 min-h-screen pb-16">
      {status !== 'active' && (
        <Hero title="Love Day" subtitle="Mời người ấy ghép đôi để bắt đầu đếm ngày yêu và nhận quà ở mỗi cột mốc." />
      )}
      <div className={`max-w-4xl mx-auto px-4 space-y-6 ${status === 'active' ? 'pt-10' : ''}`}>
        {error ? (
          <ErrorState title="Không tải được Love Day" message={error.message} onRetry={load} />
        ) : status === 'active' ? (
          <ActiveCouple couple={couple} claiming={busy} onClaim={claim} onMilestoneReached={milestoneReached}
            onRename={() => { setNewName(couple.coupleName || ''); setRenameOpen(true); }}
            onLeave={leave} />
        ) : status === 'pending' ? (
          <>
            <PendingCouple couple={couple} busy={busy} ownPhone={user?.phone}
              onCancel={cancelInvitation}
              onResend={(phone) => run('resend', async () => {
                // "Mời số khác": the old invitation is cancelled and a new one is sent with the same couple name
                await coupleApi.cancelInvitation(couple.coupleId);
                return coupleApi.create(couple.coupleName, phone);
              }, 'Đã gửi lời mời nếu số điện thoại hợp lệ')} />
            <MilestoneList milestones={milestones} />
          </>
        ) : (
          <>
            <CoupleSetup invitations={invitations} busy={busy} ownPhone={user?.phone}
              onCreate={(name, phone) => run('create', () => coupleApi.create(name, phone), 'Đã gửi lời mời nếu số điện thoại hợp lệ')}
              onAccept={(invitation) => run(`accept-${invitation.coupleId}`, () => coupleApi.accept(invitation.coupleId), 'Hai bạn đã chính thức thành cặp đôi')}
              onDecline={declineInvitation} />
            <MilestoneList milestones={milestones} />
          </>
        )}
        {status === 'active' && (
          <p className="text-center text-sm text-gray-500">
            <Gift className="inline w-4 h-4 text-primary-500" /> Voucher nhận được nằm trong <Link to="/me/vouchers" className="text-primary-600 font-medium hover:underline">Ví voucher</Link>, dùng chung cho cả hai.
          </p>
        )}
      </div>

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
        <p className="text-xs text-gray-400 mt-2">Cả hai bạn đều đổi được tên. Ngày yêu tính từ lúc ghép đôi và không thể chỉnh sửa.</p>
      </Modal>
    </div>
  );
};

export default LoveDay;
