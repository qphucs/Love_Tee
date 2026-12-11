import { useCallback, useEffect, useState } from 'react';
import { CalendarHeart, Check, PartyPopper, Send } from 'lucide-react';
import { adminCoupleApi, adminVoucherApi } from '../../../services/adminApi';
import Loading from '../../../components/shared/Loading';
import ErrorState from '../../../components/shared/ErrorState';
import Modal from '../../../components/ui/Modal';
import useToast from '../../../hooks/useToast';
import { formatDate, formatDateTime } from '../../../utils/formatDate';
import { formatNumber } from '../../../utils/numberFormat';

const RANGES = [7, 30, 90];

/** The suggested greeting for a moment ("Chúc mừng Thư & Huy tròn 3 năm yêu..."), editable before sending. */
const defaultMessage = (item) => `Chúc mừng ${item.coupleName || 'hai bạn'} ${item.momentName.toLowerCase().startsWith('tròn')
  ? item.momentName.charAt(0).toLowerCase() + item.momentName.slice(1) : `đạt mốc ${item.momentName}`}! LoveTee chúc hai bạn luôn hạnh phúc và mặc đồ đôi thật xinh.`;

/** Members met at the counter have no account: the web notification cannot reach them, the seller calls or texts. */
const NoAccountNote = ({ members }) => (members?.length ? (
  <p className="mt-1 text-xs text-amber-700 bg-amber-50 rounded-lg px-2 py-1">
    Không nhận được thông báo trên web (khách tại quầy, chưa có tài khoản):{' '}
    {members.map((member) => `${member.fullName} ${member.phone}`).join(', ')}. Hãy gọi điện hoặc nhắn tin chúc mừng.
  </p>
) : null);

const whenText = (daysLeft) => (daysLeft === 0 ? 'Hôm nay' : daysLeft === 1 ? 'Ngày mai' : `Còn ${daysLeft} ngày`);

/** Greeting box: the message (prefilled) and an optional running voucher given to the couple. */
const GreetModal = ({ item, onClose, onSent }) => {
  const toast = useToast();
  const [message, setMessage] = useState(() => defaultMessage(item));
  const [voucherId, setVoucherId] = useState('');
  const [vouchers, setVouchers] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    adminVoucherApi.search({ state: 'running', isActive: true, size: 50 })
      .then((page) => setVouchers(page?.items || []))
      .catch(() => setVouchers([]));
  }, []);

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      await adminCoupleApi.greet(item.coupleId, { message, voucherId: voucherId ? Number(voucherId) : null });
      toast.success(`Đã gửi lời chúc cho ${item.coupleName || 'cặp đôi'}`);
      onSent();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open size="md" title={`Chúc mừng ${item.coupleName || 'cặp đôi'}`} onClose={onClose}
      footer={(
        <>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Huỷ</button>
          <button type="button" onClick={send} disabled={busy || !message.trim()}
            className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50">
            <Send className="w-4 h-4" /> Gửi cho cả hai
          </button>
        </>
      )}>
      <div className="space-y-3 text-sm">
        <p className="text-gray-600">
          {item.owner?.fullName} & {item.partner?.fullName} · {item.momentName} vào <strong>{formatDate(item.momentDate)}</strong> ({whenText(item.daysLeft).toLowerCase()}).
          Lời chúc hiện trong thông báo của cả hai khách.
        </p>
        <NoAccountNote members={item.withoutAccount} />
        <label className="block">
          <span className="text-gray-700 font-medium">Lời chúc</span>
          <textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={400} rows={4}
            className="mt-1 w-full input-field" />
          <span className="text-xs text-gray-400">{message.length}/400</span>
        </label>
        <label className="block">
          <span className="text-gray-700 font-medium">Tặng kèm voucher (không bắt buộc)</span>
          <select value={voucherId} onChange={(event) => setVoucherId(event.target.value)} className="mt-1 w-full input-field">
            <option value="">Không tặng voucher</option>
            {vouchers.map((voucher) => <option key={voucher.voucherId} value={voucher.voucherId}>{voucher.code} · {voucher.title}</option>)}
          </select>
          <span className="text-xs text-gray-400">Voucher dùng chung cho cặp đôi, 1 lần, hạn tối đa 30 ngày.</span>
        </label>
        {error && <p className="text-red-600">{error}</p>}
      </div>
    </Modal>
  );
};

/**
 * "Lịch kỷ niệm": active couples whose next moment (a Love Milestone or a whole year together) comes within 7 / 30 /
 * 90 days, soonest first, so the shop congratulates them before the day; each moment is greeted once.
 */
const AnniversaryTab = () => {
  const [days, setDays] = useState(30);
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [greeting, setGreeting] = useState(null);

  const load = useCallback(() => {
    setError(null);
    adminCoupleApi.getUpcoming(days).then(setItems).catch(setError);
  }, [days]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="list-body space-y-5">
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-gray-600 mr-1">Sắp tới trong</span>
        {RANGES.map((range) => (
          <button key={range} type="button" onClick={() => setDays(range)}
            className={`px-3 py-1.5 rounded-full font-medium ${days === range ? 'bg-primary-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}>
            {range} ngày
          </button>
        ))}
        {items && <span className="ml-auto text-gray-500">{items.length} cặp · {items.filter((item) => !item.greetedAt).length} chưa chúc</span>}
      </div>
      <div className="list-card bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <div className="list-scroll">
        {error ? <div className="p-4"><ErrorState title="Không tải được lịch kỷ niệm" message={error.message} onRetry={load} /></div>
          : !items ? <Loading text="Đang tải lịch kỷ niệm..." />
            : items.length === 0 ? (
              <div className="py-12 text-center text-gray-500 text-sm">
                <CalendarHeart className="w-8 h-8 mx-auto text-primary-200 mb-2" />
                Không có cặp đôi nào tới mốc trong {days} ngày tới.
              </div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {items.map((item) => (
                  <li key={item.coupleId} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className={`w-16 shrink-0 text-center rounded-xl py-2 ${item.daysLeft <= 7 ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-600'}`}>
                      <p className="text-lg font-bold leading-none">{formatDate(item.momentDate).slice(0, 5)}</p>
                      <p className="text-[11px] mt-1">{whenText(item.daysLeft)}</p>
                    </div>
                    <div className="flex-1 min-w-0 text-sm">
                      <p className="font-semibold text-gray-900 inline-flex items-center gap-1.5">
                        <PartyPopper className="w-4 h-4 text-amber-500" /> {item.coupleName || `Cặp đôi #${item.coupleId}`} · {item.momentName}
                      </p>
                      <p className="text-gray-600">{item.owner?.fullName} ({item.owner?.phone}) & {item.partner?.fullName} ({item.partner?.phone})</p>
                      <p className="text-xs text-gray-400">Đang yêu {formatNumber(item.loveDays)} ngày · mốc là ngày yêu thứ {formatNumber(item.momentDays)}</p>
                      <NoAccountNote members={item.withoutAccount} />
                    </div>
                    {item.greetedAt ? (
                      <span className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-full px-3 py-1.5">
                        <Check className="w-3.5 h-3.5" /> Đã chúc {formatDateTime(item.greetedAt, { seconds: false })}
                      </span>
                    ) : (
                      <button type="button" onClick={() => setGreeting(item)}
                        className="shrink-0 px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-primary-700">
                        <Send className="w-4 h-4" /> Gửi lời chúc
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
        </div>
      </div>
      {greeting && <GreetModal item={greeting} onClose={() => setGreeting(null)} onSent={() => { setGreeting(null); load(); }} />}
    </div>
  );
};

export default AnniversaryTab;
