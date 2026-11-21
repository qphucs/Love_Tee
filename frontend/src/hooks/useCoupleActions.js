import { useState } from 'react';
import coupleApi from '../services/coupleApi';
import useConfirm from './useConfirm';
import useToast from './useToast';

/**
 * Couple invitations shared by "Love Day" and "Hồ sơ couple": invite by ID LoveTee, invite someone else, cancel,
 * accept, decline. Each action shows a toast and calls reload(); the ones that change data ask for confirmation
 * first (the request runs inside the box, which stays open with the error when it fails).
 * busy: key of the running action ('create', 'resend', 'accept-12'...), for spinners.
 */
const useCoupleActions = (reload) => {
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState(null);

  /** Runs an action, shows its result as a toast and reloads; resolves true on success. */
  const run = async (key, action, successText) => {
    setBusy(key);
    try {
      const result = await action();
      toast.success(result?.message || successText);
      await reload();
      return true;
    } catch (err) {
      // apiClient showed the error
      if (err.status === 404 || err.status === 409) await reload();
      return false;
    } finally {
      setBusy(null);
    }
  };

  /** The same, after the confirmation box. */
  const confirmAndRun = async (options, action, successText) => {
    let result = null;
    const ok = await confirm({
      ...options,
      onConfirm: async () => {
        try {
          result = await action();
        } catch (err) {
          if (err.status === 404 || err.status === 409) reload();
          throw err;
        }
      },
    });
    if (!ok) return false;
    toast.success(result?.message || successText);
    await reload();
    return true;
  };

  return {
    busy,
    setBusy,
    run,
    confirmAndRun,
    /** The form already confirmed (it shows who the ID belongs to). */
    invite: (coupleName, loveId, anniversaryDate) => run('create', () => coupleApi.create(coupleName, loveId, anniversaryDate), 'Đã gửi lời mời ghép đôi'),
    /** "Mời người khác": the pending invitation is cancelled and a new one is sent. */
    resend: (coupleId) => (coupleName, loveId, anniversaryDate) => run('resend', async () => {
      await coupleApi.cancelInvitation(coupleId);
      return coupleApi.create(coupleName, loveId, anniversaryDate);
    }, 'Đã gửi lời mời ghép đôi'),
    cancelInvitation: (coupleId) => confirmAndRun({
      title: 'Huỷ lời mời ghép đôi?',
      message: 'Lời mời đang chờ người ấy chấp nhận sẽ bị huỷ. Bạn có thể mời lại sau.',
      confirmText: 'Huỷ lời mời',
      cancelText: 'Giữ lời mời',
      tone: 'danger',
    }, () => coupleApi.cancelInvitation(coupleId), 'Đã huỷ lời mời'),
    accept: (invitation) => confirmAndRun({
      title: `Ghép đôi với ${invitation.inviterName || 'người ấy'}?`,
      message: `Cặp đôi “${invitation.coupleName}”. Bộ đếm ngày yêu bắt đầu ngay khi bạn chấp nhận. Ngày bắt đầu yêu đã chọn: ${invitation.anniversaryDate}.`,
      details: ['Mỗi tài khoản chỉ ở trong một cặp đôi; các lời mời khác sẽ tự huỷ.'],
      confirmText: 'Chấp nhận',
    }, () => coupleApi.accept(invitation.coupleId), 'Hai bạn đã chính thức thành cặp đôi'),
    decline: (invitation) => confirmAndRun({
      title: 'Từ chối lời mời ghép đôi?',
      message: `Lời mời${invitation.inviterName ? ` của ${invitation.inviterName}` : ''}${invitation.coupleName ? ` (${invitation.coupleName})` : ''} sẽ bị từ chối.`,
      confirmText: 'Từ chối',
      tone: 'danger',
    }, () => coupleApi.decline(invitation.coupleId), 'Đã từ chối lời mời'),
  };
};

export default useCoupleActions;
