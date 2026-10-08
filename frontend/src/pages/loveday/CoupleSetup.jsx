import { useState } from 'react';
import { Heart, Loader2, Mail } from 'lucide-react';
import { formatDateTime } from '../../utils/formatDate';

const PHONE_PATTERN = /^0\d{9}$/;

/** No couple yet: invitations received (accept / decline) and the form to invite the partner. */
const CoupleSetup = ({ invitations, onCreate, onAccept, onDecline, busy, ownPhone }) => {
  const [coupleName, setCoupleName] = useState('');
  const [partnerPhone, setPartnerPhone] = useState('');
  const [errors, setErrors] = useState({});

  const submit = (event) => {
    event.preventDefault();
    const found = {};
    if (!coupleName.trim()) found.coupleName = 'Vui lòng nhập tên cặp đôi';
    else if (coupleName.trim().length > 50) found.coupleName = 'Tên cặp đôi tối đa 50 ký tự';
    if (!PHONE_PATTERN.test(partnerPhone.trim())) found.partnerPhone = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0';
    else if (ownPhone && partnerPhone.trim() === ownPhone) found.partnerPhone = 'Đây là số điện thoại của bạn';
    setErrors(found);
    if (Object.keys(found).length === 0) onCreate(coupleName.trim(), partnerPhone.trim());
  };

  return (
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

      <section className="bg-white rounded-3xl border border-pink-100 p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900 mb-1">
          <Heart className="w-5 h-5 text-primary-500 fill-primary-100" /> Tạo hồ sơ cặp đôi
        </h2>
        <p className="text-sm text-gray-500 mb-5">
          Mời người ấy bằng số điện thoại đã đăng ký LoveTee. Bộ đếm ngày yêu bắt đầu đúng lúc người ấy chấp nhận lời mời.
        </p>
        <form onSubmit={submit} noValidate className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="coupleName" className="block text-sm font-medium text-gray-700 mb-1">Tên cặp đôi</label>
            <input id="coupleName" value={coupleName} maxLength={50} placeholder="VD: Hải & Trà"
              onChange={(event) => { setCoupleName(event.target.value); setErrors((current) => ({ ...current, coupleName: undefined })); }}
              aria-invalid={Boolean(errors.coupleName)} className="input-field py-2" />
            {errors.coupleName && <p className="text-xs text-red-600 mt-1">{errors.coupleName}</p>}
          </div>
          <div>
            <label htmlFor="partnerPhone" className="block text-sm font-medium text-gray-700 mb-1">Số điện thoại người ấy</label>
            <input id="partnerPhone" value={partnerPhone} inputMode="tel" maxLength={10} placeholder="09xxxxxxxx"
              onChange={(event) => { setPartnerPhone(event.target.value.replace(/\D/g, '')); setErrors((current) => ({ ...current, partnerPhone: undefined })); }}
              aria-invalid={Boolean(errors.partnerPhone)} className="input-field py-2 font-mono" />
            {errors.partnerPhone && <p className="text-xs text-red-600 mt-1">{errors.partnerPhone}</p>}
          </div>
          <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center gap-3">
            <button type="submit" disabled={Boolean(busy)} className="btn-primary px-6 py-2.5 inline-flex items-center justify-center gap-2 disabled:opacity-60">
              {busy === 'create' && <Loader2 className="w-4 h-4 animate-spin" />} Gửi lời mời
            </button>
            <p className="text-xs text-gray-500">Lời mời có hiệu lực 7 ngày. Thời điểm ghép đôi không thể chỉnh sửa sau này.</p>
          </div>
        </form>
      </section>
    </div>
  );
};

export default CoupleSetup;
