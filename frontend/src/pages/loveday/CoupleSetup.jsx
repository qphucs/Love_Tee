import { Heart, Loader2, Mail } from 'lucide-react';
import { formatDate, formatDateTime } from '../../utils/formatDate';
import InviteByIdForm from '../../components/couple/InviteByIdForm';
import LoveIdCard from '../../components/account/LoveIdCard';

/**
 * No couple yet: invitations received (accept / decline), the customer's own ID LoveTee (to give to the partner) and
 * the form to invite the partner by their ID. onCreate(coupleName, loveId, anniversaryDate) resolves true when sent.
 */
const CoupleSetup = ({ invitations, onCreate, onAccept, onDecline, busy, myLoveId, loveIdChangesLeft, onLoveIdChanged }) => (
  <div className="space-y-6">
    {invitations.length > 0 && (
      <section className="bg-white rounded-3xl border-2 border-primary-200 p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900 mb-4">
          <Mail className="w-5 h-5 text-primary-500" /> Lời mời ghép đôi dành cho bạn
        </h2>
        <ul className="space-y-3">
          {invitations.map((invitation) => (
            <li key={invitation.coupleId} className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-2xl bg-pinky-50/70">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900">{invitation.inviterName} mời bạn ghép đôi</p>
                <p className="text-sm text-gray-600">Cặp đôi: “{invitation.coupleName}”</p>
                <p className="text-xs text-gray-500">Ngày bắt đầu yêu: <strong>{formatDate(invitation.anniversaryDate)}</strong></p>
                <p className="text-xs text-gray-400">Gửi lúc {formatDateTime(invitation.invitedAt)} · hết hạn lúc {formatDateTime(invitation.expiresAt)}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" disabled={Boolean(busy)} onClick={() => onDecline(invitation)}
                  className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-60">
                  Từ chối
                </button>
                <button type="button" disabled={Boolean(busy)} onClick={() => onAccept(invitation)}
                  className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold hover:bg-primary-700 inline-flex items-center gap-2 disabled:opacity-60">
                  {busy === `accept-${invitation.coupleId}` && <Loader2 className="w-4 h-4 animate-spin" />} Chấp nhận
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    )}

    {myLoveId && (
      <LoveIdCard loveId={myLoveId} changesLeftToday={loveIdChangesLeft} onChanged={onLoveIdChanged} compact />
    )}

    <section className="bg-white rounded-3xl border border-pink-100 p-6 shadow-sm">
      <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900 mb-1">
        <Heart className="w-5 h-5 text-primary-500 fill-primary-100" /> {invitations.length > 0 ? 'Hoặc mời người khác' : 'Tạo hồ sơ cặp đôi'}
      </h2>
      <p className="text-sm text-gray-500 mb-5">
        Nhập ID LoveTee của người ấy (dạng LT-XXXXXX), bấm Kiểm tra để chắc đúng người, rồi gửi lời mời.
        Bộ đếm ngày yêu bắt đầu đúng lúc người ấy chấp nhận. Ngày bắt đầu yêu hai bạn chọn được ghi trên hồ sơ cặp đôi.
      </p>
      <InviteByIdForm onInvite={onCreate} busy={busy === 'create'} />
    </section>
  </div>
);

export default CoupleSetup;
