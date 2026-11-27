import { useEffect, useState } from 'react';
import { Heart, Loader2, Sparkles, Ticket } from 'lucide-react';
import Modal from '../ui/Modal';
import voucherApi from '../../services/voucherApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate } from '../../utils/formatDate';

/**
 * Voucher picker of the cart (GET /checkout/vouchers): the discount of each voucher for the current cart is computed
 * by the backend; the biggest discount of each kind is suggested ("Giảm nhiều nhất"); vouchers that cannot be used
 * for this order are dimmed with the reason ("Đơn từ 500.000 ₫", "Đơn đã được miễn phí vận chuyển", "Đã hết hạn").
 * reloadKey: anything that changes the cart (the list is fetched again when it changes while open).
 */
const VoucherPickerModal = ({ open, reloadKey, cartItemIds, appliedCodes = [], onPick, onClose, busy = false }) => {
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // the array is new on every render: the effect depends on its content (a string), not on its identity
  const idsKey = cartItemIds ? cartItemIds.join(',') : null;

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');
    voucherApi.getCheckoutOptions(idsKey === null ? undefined : idsKey.split(',').filter(Boolean).map(Number))
      .then((items) => { if (!cancelled) setVouchers(items); })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, reloadKey, idsKey]);

  const suggested = vouchers.filter((voucher) => voucher.recommended && !appliedCodes.includes(voucher.code));

  return (
    <Modal open={open} title="Chọn voucher" size="md" onClose={onClose}>
      {loading ? (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Đang tải voucher...</p>
      ) : error ? (
        <p className="py-6 text-sm text-red-600">{error}</p>
      ) : vouchers.length === 0 ? (
        <p className="py-10 text-center text-sm text-gray-500">Bạn chưa có voucher nào dùng được cho đơn này.</p>
      ) : (
        <>
          {suggested.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-pink-50 px-4 py-3 text-sm">
              <span className="flex items-center gap-2 text-pink-700">
                <Sparkles className="w-4 h-4" />
                Gợi ý: {suggested.map((voucher) => `${voucher.label || voucher.code} (-${formatCurrency(voucher.discountAmount)})`).join(' + ')}
              </span>
              <button type="button" disabled={busy} onClick={() => onPick(suggested)}
                className="rounded-xl bg-pink-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-pink-700 disabled:opacity-60">
                Dùng gợi ý
              </button>
            </div>
          )}
          <p className="mb-3 text-xs text-gray-500">Mỗi đơn dùng tối đa 1 voucher giảm giá và 1 voucher miễn phí vận chuyển.</p>
          <ul className="space-y-3">
            {vouchers.map((voucher) => {
              const applied = appliedCodes.includes(voucher.code);
              return (
                <li key={voucher.code}>
                  <button
                    type="button"
                    disabled={!voucher.eligible || applied || busy}
                    onClick={() => onPick([voucher])}
                    className={`w-full text-left flex gap-3 p-3 rounded-2xl border transition-colors ${voucher.eligible && !applied
                      ? `hover:bg-pink-50 ${voucher.recommended ? 'border-pink-400 ring-1 ring-pink-200' : 'border-pink-200'}`
                      : 'border-gray-100 opacity-60 cursor-not-allowed'}`}
                  >
                    <span className="w-11 h-11 shrink-0 rounded-xl bg-pink-100 text-pink-600 flex items-center justify-center">
                      {voucher.isCoupleOnly ? <Heart className="w-5 h-5" /> : <Ticket className="w-5 h-5" />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-gray-900">{voucher.label || voucher.code}</span>
                        {voucher.recommended && <span className="text-[11px] px-2 py-0.5 rounded-full bg-pink-600 text-white">Giảm nhiều nhất</span>}
                        {voucher.milestoneName && <span className="text-[11px] px-2 py-0.5 rounded-full bg-pink-50 text-pink-700">Quà cột mốc {voucher.milestoneName}</span>}
                        {voucher.source === 'public' && <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">Mã công khai</span>}
                      </span>
                      <span className="block text-sm text-gray-700">{voucher.summary}</span>
                      <span className="block text-xs text-gray-500">
                        {voucher.conditions}{voucher.expiresAt ? ` · HSD ${formatDate(voucher.expiresAt)}` : ''}
                      </span>
                      {!voucher.eligible && <span className="block text-xs text-red-600 mt-0.5">{voucher.reason}</span>}
                      {applied && <span className="block text-xs text-emerald-600 mt-0.5">Đã áp dụng</span>}
                    </span>
                    {voucher.eligible && (
                      <span className="self-center text-sm font-semibold text-pink-600 whitespace-nowrap">-{formatCurrency(voucher.discountAmount)}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Modal>
  );
};

export default VoucherPickerModal;
