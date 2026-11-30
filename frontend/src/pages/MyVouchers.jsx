import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Copy, Heart, Ticket, TimerReset } from 'lucide-react';
import voucherApi from '../services/voucherApi';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import EmptyState from '../components/shared/EmptyState';
import Pagination, { PAGE_SIZES } from '../components/shared/Pagination';
import { formatDate, formatDateTime } from '../utils/formatDate';
import toast from '../components/feedback/toastStore';

const TABS = [
  { key: 'available', label: 'Có thể dùng' },
  { key: 'used', label: 'Đã dùng' },
  { key: 'expired', label: 'Hết hạn' },
];

const EMPTY_TEXT = {
  available: 'Bạn chưa có voucher nào. Nhận quà cột mốc ở Love Day hoặc nhập mã khuyến mãi khi đặt hàng.',
  used: 'Bạn chưa dùng voucher nào.',
  expired: 'Không có voucher hết hạn.',
};

const VoucherCard = ({ voucher, tab }) => {
  const [copied, setCopied] = useState(false);
  const muted = tab !== 'available';
  const urgent = tab === 'available' && voucher.daysLeft != null && voucher.daysLeft <= 3;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(voucher.code);
      toast.success(`Đã sao chép mã ${voucher.code}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard not available: the code is still visible on the card
    }
  };

  return (
    <article className={`flex rounded-2xl border bg-white overflow-hidden ${muted ? 'border-gray-100 opacity-70' : 'border-pink-100 shadow-sm'}`}>
      <div className={`w-24 sm:w-28 shrink-0 flex flex-col items-center justify-center gap-1 p-3 text-center ${muted ? 'bg-gray-100 text-gray-500' : 'bg-pink-500 text-white'}`}>
        {voucher.sharedWithCouple ? <Heart className="w-6 h-6" /> : <Ticket className="w-6 h-6" />}
        <span className="text-[11px] font-semibold leading-tight">{voucher.sharedWithCouple ? 'Voucher cặp đôi' : 'Voucher'}</span>
      </div>
      <div className="flex-1 min-w-0 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-bold text-gray-900">{voucher.label || voucher.code}</span>
          {voucher.source === 'milestone' && voucher.milestoneName && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-pink-50 text-pink-700">Quà cột mốc {voucher.milestoneName}</span>
          )}
          {voucher.source === 'public' && <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">Mã công khai</span>}
        </div>
        <p className="mt-1 font-semibold text-gray-900">{voucher.summary}</p>
        <p className="text-sm text-gray-500">{voucher.conditions}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          {tab === 'used' && voucher.usedAt && <span className="text-gray-500">Đã dùng lúc {formatDateTime(voucher.usedAt)}</span>}
          {tab !== 'used' && (voucher.expiresAt
            ? <span className={urgent ? 'text-red-600 font-semibold inline-flex items-center gap-1' : 'text-gray-500'}>
                {urgent && <TimerReset className="w-3.5 h-3.5" />}
                HSD {formatDate(voucher.expiresAt)}{urgent ? ` · còn ${voucher.daysLeft === 0 ? 'hôm nay' : `${voucher.daysLeft} ngày`}` : ''}
              </span>
            : <span className="text-gray-500">Không giới hạn thời gian</span>)}
        </div>
      </div>
      {tab === 'available' && (
        <div className="flex flex-col justify-center gap-2 p-3 border-l border-dashed border-pink-100">
          <button type="button" onClick={copy} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-pink-50 text-pink-700 text-xs font-semibold hover:bg-pink-100">
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copied ? 'Đã chép' : 'Sao chép'}
          </button>
          <Link to="/products" className="text-center text-xs font-semibold text-gray-600 hover:text-pink-600">Dùng ngay</Link>
        </div>
      )}
    </article>
  );
};

/** /me/vouchers — vouchers of the customer and of the customer's couple. */
const MyVouchers = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.some((item) => item.key === searchParams.get('tab')) ? searchParams.get('tab') : 'available';
  const page = Math.max(0, (Number(searchParams.get('page')) || 1) - 1);
  const size = PAGE_SIZES.includes(Number(searchParams.get('size'))) ? Number(searchParams.get('size')) : 10;
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setResult(await voucherApi.getMine(tab, page, size));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [tab, page, size]);

  // page and size stay in the URL (F5 keeps the page); a new tab starts at page 1
  const goTo = (changes) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    return next;
  });
  const vouchers = result?.items || [];

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <h2 className="text-2xl font-bold text-warm-900">Kho voucher</h2>
      <p className="text-sm text-gray-500 mt-1">Voucher của bạn và voucher dùng chung với người ấy.</p>
      <Link to="/minigame" className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-warm-900 p-4 text-white">
        <span><span className="block font-bold">Lật thẻ, nhận voucher đến 50.000đ</span><span className="block text-xs text-warm-300 mt-1">1 lượt miễn phí mỗi ngày · Áp dụng đơn từ 200.000đ</span></span>
        <span className="shrink-0 text-sm font-semibold">Chơi ngay →</span>
      </Link>

      <div role="tablist" className="mt-6 flex gap-2 overflow-x-auto pb-1">
        {TABS.map((item) => (
          <button key={item.key} type="button" role="tab" aria-selected={tab === item.key}
            onClick={() => setSearchParams(item.key === 'available' ? {} : { tab: item.key })}
            className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap ${tab === item.key ? 'bg-pink-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {loading ? <Loading text="Đang tải voucher..." /> : error ? (
          <ErrorState title="Không tải được voucher" message={error.message} onRetry={load} />
        ) : !result || vouchers.length === 0 ? (
          <EmptyState icon={Ticket} title="Chưa có voucher" description={EMPTY_TEXT[tab]}
            actionText={tab === 'available' ? 'Đến Love Day' : undefined} actionLink={tab === 'available' ? '/loveday' : undefined} />
        ) : (
          <>
            <div className="grid grid-cols-1 2xl:grid-cols-2 gap-3 items-start">
              {vouchers.map((voucher) => <VoucherCard key={voucher.customerVoucherId} voucher={voucher} tab={tab} />)}
            </div>
            <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
              onPageChange={(next) => goTo({ page: next ? String(next + 1) : '' })}
              onSizeChange={(value) => goTo({ size: value === 10 ? '' : String(value), page: '' })} className="mt-4 bg-white rounded-2xl border border-gray-100" />
          </>
        )}
      </div>
    </div>
  );
};

export default MyVouchers;
