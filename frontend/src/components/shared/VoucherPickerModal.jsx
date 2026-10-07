import { useEffect, useState } from 'react';
import { Heart, Loader2, Ticket } from 'lucide-react';
import Modal from '../ui/Modal';
import voucherApi from '../../services/voucherApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate } from '../../utils/formatDate';

/**
 * Voucher picker for an order (GET /vouchers/available): usable vouchers first with the expected discount,
 * vouchers failing a condition of this order dimmed with the reason.
 */
const VoucherPickerModal = ({ open, subtotal, shippingFee, appliedCodes = [], onPick, onClose }) => {
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');
    voucherApi.getAvailable(subtotal, shippingFee)
      .then((items) => { if (!cancelled) setVouchers(items); })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, subtotal, shippingFee]);

  return (
    <Modal open={open} title="Chọn voucher" size="md" onClose={onClose}>
      {loading ? (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Đang tải voucher...</p>
      ) : error ? (
        <p className="py-6 text-sm text-red-600">{error}</p>
      ) : vouchers.length === 0 ? (
        <p className="py-10 text-center text-sm text-gray-500">Bạn chưa có voucher nào dùng được cho đơn này.</p>
      ) : (
        <ul className="space-y-3">
          {vouchers.map((voucher) => {
            const applied = appliedCodes.includes(voucher.code);
            return (
              <li key={voucher.code}>
                <button
                  type="button"
                  disabled={!voucher.eligible || applied}
                  onClick={() => onPick(voucher.code)}
                  className={`w-full text-left flex gap-3 p-3 rounded-2xl border transition-colors ${voucher.eligible && !applied
                    ? 'border-pink-200 hover:bg-pink-50' : 'border-gray-100 opacity-60 cursor-not-allowed'}`}
                >
                  <span className="w-11 h-11 shrink-0 rounded-xl bg-pink-100 text-pink-600 flex items-center justify-center">
                    {voucher.isCoupleOnly ? <Heart className="w-5 h-5" /> : <Ticket className="w-5 h-5" />}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-gray-900">{voucher.code}</span>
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
      )}
    </Modal>
  );
};

export default VoucherPickerModal;
