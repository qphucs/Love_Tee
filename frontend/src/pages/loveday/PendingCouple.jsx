import { useState } from 'react';
import { Hourglass, Loader2 } from 'lucide-react';
import { formatDateTime } from '../../utils/formatDate';

const PHONE_PATTERN = /^0\d{9}$/;

/** Owner of a pending couple: waiting for the partner, cancel, or invite another number (cancel + new invitation). */
const PendingCouple = ({ couple, onCancel, onResend, busy, ownPhone }) => {
  const [resendOpen, setResendOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');

  const resend = (event) => {
    event.preventDefault();
    if (!PHONE_PATTERN.test(phone)) {
      setError('Số điện thoại gồm 10 chữ số, bắt đầu bằng 0');
      return;
    }
    if (ownPhone && phone === ownPhone) {
      setError('Đây là số điện thoại của bạn');
      return;
    }
    onResend(phone).then((sent) => {
      if (sent) {
        setResendOpen(false);
        setPhone('');
      }
    });
  };

  return (
    <section className="bg-white rounded-3xl border border-amber-200 p-6 shadow-sm text-center">
      <span className="mx-auto w-14 h-14 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mb-3">
        <Hourglass className="w-7 h-7" />
      </span>
      <h2 className="text-xl font-bold text-gray-900">“{couple.coupleName}” đang chờ người ấy chấp nhận</h2>
      <p className="text-sm text-gray-600 mt-1">
        Đã mời số <span className="font-mono font-semibold">{couple.invitation?.invitedPhone}</span>
      </p>
      <p className="text-sm text-gray-500 mt-1">
        Gửi lúc {formatDateTime(couple.invitation?.invitedAt)} · hết hạn lúc {formatDateTime(couple.invitation?.expiresAt)}
      </p>
      <p className="text-xs text-gray-400 mt-1">Nếu số điện thoại chưa đăng ký LoveTee, người ấy sẽ không nhận được lời mời.</p>

      {resendOpen ? (
        <form onSubmit={resend} noValidate className="mt-5 flex flex-col sm:flex-row gap-2 justify-center">
          <label htmlFor="resendPhone" className="sr-only">Số điện thoại người ấy</label>
          <input id="resendPhone" value={phone} inputMode="tel" maxLength={10} placeholder="09xxxxxxxx" autoFocus
            onChange={(event) => { setPhone(event.target.value.replace(/\D/g, '')); setError(''); }}
            className="input-field py-2 font-mono sm:w-48" />
          <button type="submit" disabled={Boolean(busy)} className="btn-primary px-4 py-2 inline-flex items-center justify-center gap-2 disabled:opacity-60">
            {busy === 'resend' && <Loader2 className="w-4 h-4 animate-spin" />} Gửi lời mời
          </button>
          <button type="button" onClick={() => setResendOpen(false)} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">Đóng</button>
        </form>
      ) : (
        <div className="mt-5 flex flex-wrap gap-2 justify-center">
          <button type="button" onClick={() => setResendOpen(true)} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-700 hover:bg-gray-50">
            Mời số khác
          </button>
          <button type="button" disabled={Boolean(busy)} onClick={onCancel}
            className="px-4 py-2 rounded-xl border border-red-200 text-sm text-red-600 hover:bg-red-50 inline-flex items-center gap-2 disabled:opacity-60">
            {busy === 'cancel' && <Loader2 className="w-4 h-4 animate-spin" />} Hủy lời mời
          </button>
        </div>
      )}
      {error && <p className="text-xs text-red-600 mt-2">{error}</p>}
    </section>
  );
};

export default PendingCouple;
