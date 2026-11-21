import { useState } from 'react';
import { Hourglass, Loader2 } from 'lucide-react';
import { formatCountdown, formatDateTime } from '../../utils/formatDate';
import InviteByIdForm from '../../components/couple/InviteByIdForm';

/**
 * Owner of a pending couple: waiting for the partner (invited ID LoveTee and masked name; old invitations show the
 * phone), cancel, or invite someone else (retains the selected relationship date when resending).
 */
const PendingCouple = ({ couple, onCancel, onResend, busy }) => {
  const [resendOpen, setResendOpen] = useState(false);
  const invitation = couple.invitation || {};
  const left = formatCountdown(invitation.expiresAt);

  const resend = async (coupleName, loveId) => {
    const sent = await onResend(coupleName, loveId);
    if (sent) setResendOpen(false);
    return sent;
  };

  return (
    <section className="bg-white rounded-3xl border border-amber-200 p-6 shadow-sm">
      <div className="text-center">
        <span className="mx-auto w-14 h-14 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mb-3">
          <Hourglass className="w-7 h-7" />
        </span>
        <h2 className="text-xl font-bold text-gray-900">“{couple.coupleName}” đang chờ người ấy chấp nhận</h2>
        <p className="text-sm text-gray-600 mt-1">
          {invitation.invitedLoveId ? (
            <>Đã mời <strong>{invitation.invitedName}</strong> · <span className="font-mono">{invitation.invitedLoveId}</span></>
          ) : (
            <>Đã mời số <span className="font-mono font-semibold">{invitation.invitedPhone}</span></>
          )}
        </p>
        <p className="text-sm text-gray-500 mt-1">
          Gửi lúc {formatDateTime(invitation.invitedAt)} · hết hạn lúc {formatDateTime(invitation.expiresAt)}
          {left ? ` (${left})` : ''}
        </p>
      </div>

      {resendOpen ? (
        <div className="mt-6 border-t border-amber-100 pt-5">
          <p className="text-sm font-semibold text-gray-800 mb-3">Mời người khác (lời mời hiện tại sẽ bị huỷ)</p>
          <InviteByIdForm onInvite={resend} defaultName={couple.coupleName || ''} defaultDate={couple.anniversaryDate} busy={busy === 'resend'} />
          <button type="button" onClick={() => setResendOpen(false)} className="mt-3 text-sm text-gray-600 hover:underline">Đóng</button>
        </div>
      ) : (
        <div className="mt-5 flex flex-wrap gap-2 justify-center">
          <button type="button" onClick={() => setResendOpen(true)} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-700 hover:bg-gray-50">
            Mời người khác
          </button>
          <button type="button" disabled={Boolean(busy)} onClick={onCancel}
            className="px-4 py-2 rounded-xl border border-red-200 text-sm text-red-600 hover:bg-red-50 inline-flex items-center gap-2 disabled:opacity-60">
            {busy === 'cancel' && <Loader2 className="w-4 h-4 animate-spin" />} Hủy lời mời
          </button>
        </div>
      )}
    </section>
  );
};

export default PendingCouple;
