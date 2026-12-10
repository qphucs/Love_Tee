import { useCallback, useEffect, useState } from 'react';
import { Check, ChevronRight, Copy, Pencil, Plus, Power, RotateCcw, Ticket } from 'lucide-react';
import { CellStack, MobileCard } from '../../components/ui';
import useWideScreen from '../../hooks/useWideScreen';
import { adminVoucherApi } from '../../services/adminApi';
import Drawer, { DetailGrid } from '../../components/admin/Drawer';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import MoneyText from '../../components/shared/MoneyText';
import Pagination from '../../components/shared/Pagination';
import SortHeader from '../../components/shared/SortHeader';
import { StatusBadge as InvoiceStatusBadge } from '../../components/invoices/InvoiceDrawer';
import { CHANNEL_LABELS } from '../../components/invoices/invoiceLabels';
import useListQuery from '../../hooks/useListQuery';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import SearchBox from '../../components/shared/SearchBox';
import DateRangeFilter from '../../components/shared/DateRangeFilter';
import { dateRangeParams } from '../../utils/dateRange';
import Highlight from '../../components/shared/Highlight';
import NoResults from '../../components/shared/NoResults';
import usePaged from '../../hooks/usePaged';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate, formatDateTime } from '../../utils/formatDate';
import { GROUP_TONES, VOUCHER_GROUPS } from '../../utils/loveRewardOptions';
import CreateVoucherModal from './CreateVoucherModal';

const FILTER_DEFAULTS = { group: '', channel: '', condition: '', isPublic: '', isActive: '', state: '', sort: '', from: '', to: '' };

const CHANNEL_SHORT = { online: 'Chỉ online', pos: 'Chỉ tại quầy' };

/** Group badge: "Giảm giá" / "Miễn phí ship" / "Quà tặng". */
const GroupBadge = ({ voucher }) => {
  const group = VOUCHER_GROUPS.find((item) => item.value === voucher.group);
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${GROUP_TONES[voucher.group] || 'bg-gray-100 text-gray-600'}`}>
      {group?.short || voucher.groupLabel}
    </span>
  );
};

/** Conditions that narrow who can use it: "Chỉ online · Đơn đầu tiên · Cặp đôi". */
const conditionText = (voucher) => [
  CHANNEL_SHORT[voucher.channel],
  voucher.firstOrderOnly && 'Đơn đầu tiên',
  voucher.isCoupleOnly && 'Cặp đôi',
].filter(Boolean).join(' · ');

const valueText = (voucher) => {
  switch (voucher.discountType) {
    case 'percent': return `${Number(voucher.discountValue)}%`;
    case 'fixed': return formatCurrency(voucher.discountValue);
    case 'free_shipping': return Number(voucher.maxDiscountAmount) > 0 ? `Ship ≤ ${formatCurrency(voucher.maxDiscountAmount)}` : 'Freeship';
    default: return voucher.gift ? `${voucher.gift.name}${voucher.gift.quantity > 1 ? ` × ${voucher.gift.quantity}` : ''}` : 'Quà';
  }
};

/** Running / scheduled / ended / off, from the dates and the switch. */
const runState = (voucher) => {
  if (!voucher.isActive) return { label: 'Đã tắt', className: 'bg-gray-100 text-gray-500', dot: 'bg-gray-400' };
  const now = Date.now();
  if (new Date(voucher.startDate).getTime() > now) return { label: 'Sắp diễn ra', className: 'bg-sky-100 text-sky-700', dot: 'bg-sky-500' };
  if (new Date(voucher.endDate).getTime() < now) return { label: 'Hết hạn', className: 'bg-stone-200 text-stone-600', dot: 'bg-stone-500' };
  return { label: 'Đang chạy', className: 'bg-green-100 text-green-700', dot: 'bg-green-600' };
};

const StatePill = ({ voucher }) => {
  const state = runState(voucher);
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${state.className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${state.dot}`} aria-hidden="true" />
      {state.label}
    </span>
  );
};

/** "Tối đa 50.000 ₫ · Đơn từ 300.000 ₫" (only the limits the voucher has). */
const limitsText = (voucher) => [
  voucher.discountType === 'percent' && Number(voucher.maxDiscountAmount) > 0 && `Tối đa ${formatCurrency(voucher.maxDiscountAmount)}`,
  Number(voucher.minInvoiceValue) > 0 && `Đơn từ ${formatCurrency(voucher.minInvoiceValue)}`,
].filter(Boolean).join(' · ') || 'Mọi đơn hàng';

const DAY = 24 * 60 * 60 * 1000;
/** Small line under the end date: "Còn N ngày" (red at 7 days or less), "Bắt đầu dd/mm/yyyy", "Đã hết hạn". */
const deadline = (voucher) => {
  const now = Date.now();
  const start = new Date(voucher.startDate).getTime();
  const end = new Date(voucher.endDate).getTime();
  if (start > now) return { text: `Bắt đầu ${formatDate(voucher.startDate)}`, tone: '' };
  if (end < now) return { text: 'Đã hết hạn', tone: '' };
  const days = Math.ceil((end - now) / DAY);
  return { text: days <= 1 ? 'Hết hạn hôm nay' : `Còn ${days} ngày`, tone: days <= 7 ? 'font-semibold text-red-600' : '' };
};

/** Used count with a bar against the limit (or against the vouchers issued when there is no limit). */
const UsageCell = ({ voucher }) => {
  const total = voucher.usageLimit > 0 ? voucher.usageLimit : voucher.issuedCount;
  const ratio = total > 0 ? Math.min(1, voucher.usedCount / total) : 0;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline gap-1 tabular-nums text-warm-900">
        <span className="font-semibold">{voucher.usedCount}</span>
        <span className="text-xs text-warm-500">{voucher.usageLimit > 0 ? `/ ${voucher.usageLimit}` : 'lượt'}</span>
      </div>
      <div className="mt-1 h-1.5 w-full max-w-28 bg-warm-100" role="progressbar" aria-label={`Đã dùng ${voucher.code}`}
        aria-valuemin={0} aria-valuemax={total || 0} aria-valuenow={voucher.usedCount}>
        <div className="h-full bg-primary-600" style={{ width: `${Math.round(ratio * 100)}%` }} />
      </div>
      <p className="mt-1 truncate text-xs text-warm-500 tabular-nums">{voucher.usedCount} / {voucher.issuedCount ?? 0} đã cấp</p>
    </div>
  );
};

/** The code in a black block with a copy button. */
const CodeBlock = ({ code }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard refused: the code stays on screen */ }
  };
  return (
    <div className="flex items-center justify-between gap-3 bg-warm-900 px-5 py-4 text-white">
      <span className="min-w-0 break-all font-mono text-xl font-bold tracking-wider">{code}</span>
      <button type="button" onClick={copy} aria-label={`Sao chép mã ${code}`}
        className="inline-flex shrink-0 items-center gap-1.5 bg-white/10 px-3 py-2 text-xs font-semibold hover:bg-white/20">
        {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
        {copied ? 'Đã chép' : 'Sao chép'}
      </button>
    </div>
  );
};

/** Invoices that used the voucher, page by page. */
const VoucherInvoices = ({ voucherId }) => {
  const { result, error, setPage, setSize } = usePaged((page, size) => adminVoucherApi.getInvoices(voucherId, { page, size }), String(voucherId));
  if (error) return <ErrorState title="Không tải được hoá đơn" message={error.message} />;
  if (!result) return <Loading text="Đang tải hoá đơn..." />;
  if (!result.items.length) return <p className="text-sm text-gray-500">Chưa có hoá đơn nào dùng voucher này.</p>;
  return (
    <div className="border border-gray-100 rounded-xl overflow-hidden">
      <div className="overflow-x-auto [contain:paint]">
        <table className="w-full text-sm min-w-[560px]">
          <thead className="bg-gray-50 text-gray-500 text-left">
            <tr><th className="px-3 py-2 font-medium">Hoá đơn</th><th className="px-3 py-2 font-medium">Khách</th>
              <th className="px-3 py-2 font-medium text-right">Giảm</th><th className="px-3 py-2 font-medium text-right">Tổng đơn</th><th className="px-3 py-2 font-medium">Trạng thái</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {result.items.map((invoice) => (
              <tr key={invoice.invoiceId}>
                <td className="px-3 py-2"><p className="font-mono text-xs">{invoice.invoiceCode}</p>
                  <p className="text-xs text-gray-500">{CHANNEL_LABELS[invoice.channel]} · {formatDateTime(invoice.createdAt, { seconds: false })}</p></td>
                <td className="px-3 py-2 text-xs">{invoice.buyerName || '—'}{invoice.customerCode && <p className="font-mono text-gray-500">{invoice.customerCode}</p>}</td>
                <td className="px-3 py-2 text-right text-pink-600"><MoneyText value={invoice.discountAmount} /></td>
                <td className="px-3 py-2 text-right"><MoneyText value={invoice.grandTotal} /></td>
                <td className="px-3 py-2"><InvoiceStatusBadge status={invoice.invoiceStatus} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages} onPageChange={setPage} onSizeChange={setSize} />
    </div>
  );
};

/** Detail: the voucher, its usage numbers and the invoices that used it. */
const VoucherDrawer = ({ voucherId, onClose, onEdit, onToggle, inline = false }) => {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    let cancelled = false;
    adminVoucherApi.get(voucherId).then((data) => { if (!cancelled) setDetail(data); }).catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [voucherId, reloadKey]);
  const voucher = detail?.voucher;
  return (
    <Drawer open inline={inline} onClose={onClose} title={voucher ? voucher.title : 'Voucher'}
      badge={voucher && <StatePill voucher={voucher} />}
      footer={voucher && (
        <>
          <button type="button" onClick={() => onEdit(voucher)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-warm-100 px-4 py-2 text-sm font-medium hover:bg-warm-200">
            <Pencil className="w-4 h-4" /> Sửa voucher
          </button>
          <button type="button" onClick={async () => { if (await onToggle(voucher)) setReloadKey((key) => key + 1); }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium ${voucher.isActive ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-warm-900 text-white hover:bg-black'}`}>
            <Power className="w-4 h-4" /> {voucher.isActive ? 'Tắt voucher' : 'Bật voucher'}
          </button>
        </>
      )}>
      {error ? <ErrorState title="Không tải được voucher" message={error.message} /> : !detail ? <Loading text="Đang tải voucher..." /> : (
        <div className="space-y-6 text-sm">
          <CodeBlock code={voucher.code} />
          <section>
          <h3 className="font-semibold text-gray-900 mb-2">Điều kiện</h3>
          <DetailGrid rows={[
            ['Nhóm', voucher.groupLabel],
            ['Ưu đãi', `${voucher.discountTypeLabel} · ${valueText(voucher)}`],
            voucher.gift && ['Quà tặng', `${voucher.gift.name} × ${voucher.gift.quantity} · còn ${voucher.gift.available} có thể tặng`],
            ['Giới hạn', limitsText(voucher)],
            ['Khách thấy', voucher.summary],
            ['Phạm vi', `${voucher.isPublic ? 'Mã công khai' : 'Cấp riêng'}${voucher.isCoupleOnly ? ' · chỉ cặp đôi' : ''}${voucher.firstOrderOnly ? ' · chỉ đơn đầu tiên' : ''}`],
            ['Kênh', voucher.channelLabel],
            ['Thời gian', `${formatDateTime(voucher.startDate, { seconds: false })} → ${formatDateTime(voucher.endDate, { seconds: false })}`],
            voucher.linkedMilestones.length > 0 && ['Quà cột mốc', voucher.linkedMilestones.map((milestone) => milestone.milestoneName).join(', ')],
            voucher.locked && ['Khoá sửa', voucher.lockedReason],
          ]} />
          </section>
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ['Lượt đã cấp', detail.stats.issued],
              ['Lượt đã dùng', `${voucher.usedCount}${voucher.usageLimit > 0 ? ` / ${voucher.usageLimit}` : ''}`],
              ['Hoá đơn hiệu lực', detail.stats.invoiceCount],
              ['Tổng tiền đã giảm', <MoneyText key="discount" value={detail.stats.totalDiscount} />],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-gray-50 p-3"><p className="text-xs text-gray-500">{label}</p><p className="text-lg font-bold text-gray-900">{value}</p></div>
            ))}
          </section>
          <section>
            <h3 className="font-semibold text-gray-900 mb-2">Hoá đơn đã dùng voucher</h3>
            <VoucherInvoices voucherId={voucherId} />
          </section>
        </div>
      )}
    </Drawer>
  );
};

/**
 * /admin/vouchers — voucher administration (admin): codes typed or generated, never changed; used / issued vouchers
 * only extend their end date, raise their limit or turn on / off. Nothing is deleted. Server paging kept in the URL.
 */
const Vouchers = () => {
  const wide = useWideScreen();
  const voucherList = useListQuery({
    defaults: FILTER_DEFAULTS,
    fetcher: ({ condition, from, to, ...query }, options) => adminVoucherApi.search({
      ...query,
      isCoupleOnly: condition === 'couple' || undefined,
      firstOrderOnly: condition === 'first' || undefined,
      ...dateRangeParams(from, to),
    }, options),
  });
  const { params, setParams, setPage, setSize, result: list, loading, error, keyword, reload } = voucherList;
  const toast = useToast();
  const confirm = useConfirm();
  const [stats, setStats] = useState(null);
  const [editing, setEditing] = useState(null); // { voucher | null }
  const [viewing, setViewing] = useState(null);

  const loadStats = useCallback(() => {
    adminVoucherApi.getStats().then(setStats).catch(() => setStats(null));
  }, []);
  useEffect(() => {
    loadStats();
  }, [loadStats]);
  const load = () => {
    reload();
    loadStats();
  };

  const toggleVoucher = async (voucher) => {
    const linked = voucher.linkedMilestones?.filter((milestone) => milestone.isActive) || [];
    let updated = null;
    const ok = await confirm({
      title: voucher.isActive ? `Tắt voucher ${voucher.code}?` : `Bật voucher ${voucher.code}?`,
      message: voucher.isActive
        ? `"${voucher.title}": khách sẽ không dùng được voucher này nữa. Voucher đã cấp vẫn được giữ.`
        : `"${voucher.title}" sẽ dùng được trong khoảng thời gian đã đặt.`,
      blocked: voucher.isActive && linked.length
        ? `Voucher đang là quà của cột mốc đang bật: ${linked.map((milestone) => milestone.milestoneName).join(', ')}. Hãy đổi voucher của cột mốc hoặc tắt cột mốc trước.`
        : null,
      confirmText: voucher.isActive ? 'Tắt voucher' : 'Bật voucher',
      tone: voucher.isActive ? 'danger' : 'default',
      onConfirm: async () => { updated = await adminVoucherApi.setStatus(voucher.voucherId, !voucher.isActive); },
    });
    if (!ok) return false;
    toast.success(`${updated?.isActive ? 'Đã bật' : 'Đã tắt'} voucher ${updated?.code || voucher.code}`);
    load();
    return true;
  };

  const cards = [
    {
      label: 'Tổng voucher', value: stats?.total, tone: 'text-gray-900',
      note: stats && `${stats.discountCount} giảm giá · ${stats.shippingCount} freeship · ${stats.giftCount} quà`,
    },
    { label: 'Đang chạy', value: stats?.running, tone: 'text-green-600' },
    { label: 'Sắp hết hạn (≤ 7 ngày)', value: stats?.expiringSoon, tone: 'text-amber-600' },
    { label: 'Lượt đã dùng', value: stats?.totalUsed, tone: 'text-primary-600' },
  ];
  const items = list?.items || [];
  const hasFilters = Object.entries(params).some(([key, value]) => key !== 'sort' && value);
  const onSort = (sort) => setParams({ sort });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Voucher & ưu đãi</h2>
          <p className="text-sm text-gray-500 mt-1">3 nhóm: giảm giá đơn hàng, miễn phí vận chuyển, quà tặng. Mỗi đơn dùng tối đa một voucher mỗi nhóm. Voucher không bị xóa, chỉ bật/tắt; mã không đổi sau khi tạo.</p>
        </div>
        <button type="button" onClick={() => setEditing({ voucher: null })} className="btn-primary px-4 py-2.5 text-sm inline-flex items-center gap-2 self-start whitespace-nowrap shrink-0">
          <Plus className="w-4 h-4" /> Tạo voucher
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((card) => (
          <div key={card.label} className="bg-white rounded-2xl border border-gray-100 p-4">
            <p className="text-xs text-gray-500">{card.label}</p>
            <p className={`mt-1 text-2xl font-bold ${card.tone}`}>{card.value ?? '—'}</p>
            {card.note && <p className="mt-0.5 text-xs text-gray-500">{card.note}</p>}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Nhóm voucher">
        {[{ value: '', label: 'Tất cả', count: stats?.total }, ...VOUCHER_GROUPS.map((group) => ({
          ...group, count: stats?.[{ discount: 'discountCount', shipping: 'shippingCount', gift: 'giftCount' }[group.value]],
        }))].map((group) => {
          const active = params.group === group.value;
          return (
            <button key={group.value || 'all'} type="button" role="tab" aria-selected={active} onClick={() => setParams({ group: group.value })}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium ${active ? 'border-primary-600 bg-primary-600 text-white' : 'border-gray-200 bg-white text-gray-700 hover:border-primary-300'}`}>
              {group.label}
              {group.count != null && <span className={`rounded-full px-1.5 text-xs tabular-nums ${active ? 'bg-white/20' : 'bg-gray-100 text-gray-500'}`}>{group.count}</span>}
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 grid grid-cols-1 md:grid-cols-3 xl:grid-cols-7 gap-3 text-sm">
        <SearchBox {...voucherList.search} className="md:col-span-3 xl:col-span-2" placeholder="Tìm theo mã, tên voucher…" ariaLabel="Tìm voucher" />
        <select value={params.channel} onChange={(event) => setParams({ channel: event.target.value })} aria-label="Kênh áp dụng" className="px-3 py-2 border border-gray-200 rounded-xl bg-white">
          <option value="">Mọi kênh</option>
          <option value="online">Dùng được online</option>
          <option value="pos">Dùng được tại quầy</option>
          <option value="all">Chỉ voucher dùng cả hai kênh</option>
        </select>
        <select value={params.state} onChange={(event) => setParams({ state: event.target.value })} aria-label="Thời gian" className="px-3 py-2 border border-gray-200 rounded-xl bg-white">
          <option value="">Tất cả thời gian</option>
          <option value="running">Đang chạy</option>
          <option value="upcoming">Sắp diễn ra</option>
          <option value="expired">Đã hết hạn</option>
        </select>
        <select value={params.isPublic} onChange={(event) => setParams({ isPublic: event.target.value })} aria-label="Phạm vi" className="px-3 py-2 border border-gray-200 rounded-xl bg-white">
          <option value="">Công khai & cấp riêng</option>
          <option value="true">Mã công khai</option>
          <option value="false">Cấp riêng</option>
        </select>
        <div className="flex gap-2 md:col-span-3 xl:col-span-2">
          <select value={params.isActive} onChange={(event) => setParams({ isActive: event.target.value })} aria-label="Trạng thái" className="flex-1 px-3 py-2 border border-gray-200 rounded-xl bg-white">
            <option value="">Bật & tắt</option>
            <option value="true">Đang bật</option>
            <option value="false">Đã tắt</option>
          </select>
          <select value={params.condition} onChange={(event) => setParams({ condition: event.target.value })} aria-label="Điều kiện khách" className="flex-1 px-3 py-2 border border-gray-200 rounded-xl bg-white">
            <option value="">Mọi khách</option>
            <option value="couple">Chỉ cặp đôi</option>
            <option value="first">Chỉ đơn đầu tiên</option>
          </select>
          {hasFilters && (
            <button type="button" title="Xóa bộ lọc" aria-label="Xóa bộ lọc" onClick={() => setParams({ ...FILTER_DEFAULTS, keyword: '', sort: params.sort })}
              className="px-2 rounded-xl border border-gray-200 text-gray-500 hover:text-primary-600"><RotateCcw className="w-4 h-4" /></button>
          )}
        </div>
        <div className="md:col-span-3 xl:col-span-7">
          {/* voucher whose validity period overlaps the range (not only the ones created then) */}
          <DateRangeFilter from={params.from} to={params.to} onChange={setParams} label="Hiệu lực trong khoảng" />
        </div>
      </div>

      <div className={viewing && wide ? 'grid grid-cols-[minmax(0,1fr)_minmax(360px,28rem)] items-start gap-5' : ''}>
      <div className="min-w-0 bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !list ? <Loading text="Đang tải voucher..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được voucher" message={error.message} onRetry={() => load()} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText={`Không có voucher nào${hasFilters ? ' khớp bộ lọc' : ''}`} icon={Ticket} onClear={voucherList.search.onClear} />
        ) : (
          <div className={loading ? 'opacity-60' : ''}>
            <ul className="md:hidden space-y-2 p-3 bg-warm-50/60">
              {items.map((voucher) => (
                <li key={voucher.voucherId}>
                  <MobileCard active={voucher.voucherId === viewing} onClick={() => setViewing(voucher.voucherId)}
                    code={<Highlight text={voucher.code} keyword={keyword} />}
                    status={<StatePill voucher={voucher} />}
                    title={voucher.title}
                    subtitle={`Hết hạn ${formatDate(voucher.endDate)} · đã dùng ${voucher.usedCount}${voucher.usageLimit > 0 ? `/${voucher.usageLimit}` : ''}`}
                    amount={valueText(voucher)} />
                </li>
              ))}
            </ul>
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[820px] table-fixed text-sm">
              <colgroup>
                <col className="w-[28%]" /><col className="w-[22%]" /><col className="w-[18%]" /><col className="w-[15%]" /><col className="w-[13%]" /><col className="w-12" />
              </colgroup>
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <SortHeader field="code" label="Voucher" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3 font-medium">Ưu đãi</th>
                  <SortHeader field="usedCount" label="Đã dùng" sort={params.sort} onSort={onSort} first="desc" />
                  <SortHeader field="endDate" label="Hạn dùng" sort={params.sort} onSort={onSort} first="desc" />
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <th className="px-2 py-3"><span className="sr-only">Mở chi tiết</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((voucher) => {
                  const open = voucher.voucherId === viewing;
                  const due = deadline(voucher);
                  return (
                    <tr key={voucher.voucherId} onClick={() => setViewing(voucher.voucherId)}
                      className={`cursor-pointer ${open ? 'bg-primary-50' : 'hover:bg-gray-50'}`}>
                      <td className="px-4 py-3">
                        <CellStack
                          primary={<span className="font-mono font-semibold"><Highlight text={voucher.code} keyword={keyword} /></span>}
                          secondary={(
                            <>
                              <Highlight text={voucher.title} keyword={keyword} />
                              {conditionText(voucher) && <span className="text-primary-600"> · {conditionText(voucher)}</span>}
                            </>
                          )} />
                      </td>
                      <td className="px-4 py-3">
                        <CellStack
                          primary={<span className="flex min-w-0 items-center gap-1.5"><GroupBadge voucher={voucher} /><span className="truncate font-semibold tabular-nums">{valueText(voucher)}</span></span>}
                          secondary={limitsText(voucher)} />
                      </td>
                      <td className="px-4 py-3"><UsageCell voucher={voucher} /></td>
                      <td className="px-4 py-3">
                        <CellStack primary={formatDate(voucher.endDate)} secondary={<span className={due.tone}>{due.text}</span>} />
                      </td>
                      <td className="px-4 py-3"><StatePill voucher={voucher} /></td>
                      <td className="px-2 py-3 text-right">
                        <button type="button" aria-label={`Mở chi tiết ${voucher.code}`}
                          onClick={(event) => { event.stopPropagation(); setViewing(voucher.voucherId); }}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-warm-400 hover:bg-warm-100 hover:text-warm-900">
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        )}
        {list && !error && (
          <Pagination page={list.page} size={list.size} totalItems={list.totalItems} totalPages={list.totalPages} onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>
      {viewing && (
        <VoucherDrawer key={viewing} voucherId={viewing} inline={wide} onClose={() => setViewing(null)}
          onEdit={(voucher) => { setViewing(null); setEditing({ voucher }); }} onToggle={toggleVoucher} />
      )}
      </div>

      <CreateVoucherModal
        open={Boolean(editing)}
        voucher={editing?.voucher || null}
        onClose={() => setEditing(null)}
        onSaved={(saved, text) => {
          setEditing(null);
          toast.success(text);
          load();
        }}
      />
    </div>
  );
};

export default Vouchers;
