import { useCallback, useEffect, useState } from 'react';
import { Eye, Pencil, Plus, Power, RotateCcw, Ticket } from 'lucide-react';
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
import Highlight from '../../components/shared/Highlight';
import NoResults from '../../components/shared/NoResults';
import usePaged from '../../hooks/usePaged';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate, formatDateTime } from '../../utils/formatDate';
import { DISCOUNT_TYPES } from '../../utils/loveRewardOptions';
import CreateVoucherModal from './CreateVoucherModal';

const TYPE_BADGE = {
  percent: 'bg-pink-100 text-pink-700',
  fixed: 'bg-sky-100 text-sky-700',
  free_shipping: 'bg-emerald-100 text-emerald-700',
  gift: 'bg-amber-100 text-amber-700',
};
const FILTER_DEFAULTS = { discountType: '', isPublic: '', isActive: '', state: '', couple: '', sort: '' };

const valueText = (voucher) => {
  switch (voucher.discountType) {
    case 'percent': return `${Number(voucher.discountValue)}%`;
    case 'fixed': return formatCurrency(voucher.discountValue);
    case 'free_shipping': return 'Ship';
    default: return 'Quà';
  }
};

/** Running / scheduled / ended / off, from the dates and the switch. */
const runState = (voucher) => {
  if (!voucher.isActive) return { label: 'Đã tắt', className: 'bg-gray-100 text-gray-500' };
  const now = Date.now();
  if (new Date(voucher.startDate).getTime() > now) return { label: 'Sắp diễn ra', className: 'bg-sky-100 text-sky-700' };
  if (new Date(voucher.endDate).getTime() < now) return { label: 'Hết hạn', className: 'bg-stone-200 text-stone-600' };
  return { label: 'Đang chạy', className: 'bg-green-100 text-green-700' };
};

/** Invoices that used the voucher, page by page. */
const VoucherInvoices = ({ voucherId }) => {
  const { result, error, setPage, setSize } = usePaged((page, size) => adminVoucherApi.getInvoices(voucherId, { page, size }), String(voucherId));
  if (error) return <ErrorState title="Không tải được hoá đơn" message={error.message} />;
  if (!result) return <Loading text="Đang tải hoá đơn..." />;
  if (!result.items.length) return <p className="text-sm text-gray-500">Chưa có hoá đơn nào dùng voucher này.</p>;
  return (
    <div className="border border-gray-100 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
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
const VoucherDrawer = ({ voucherId, onClose, onEdit }) => {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let cancelled = false;
    adminVoucherApi.get(voucherId).then((data) => { if (!cancelled) setDetail(data); }).catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [voucherId]);
  const voucher = detail?.voucher;
  const state = voucher && runState(voucher);
  return (
    <Drawer open onClose={onClose} title={voucher ? `${voucher.code} · ${voucher.title}` : 'Voucher'}
      badge={state && <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${state.className}`}>{state.label}</span>}
      actions={voucher && (
        <button type="button" onClick={() => onEdit(voucher)} className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm inline-flex items-center gap-1 hover:bg-gray-50">
          <Pencil className="w-4 h-4" /> Sửa
        </button>
      )}>
      {error ? <ErrorState title="Không tải được voucher" message={error.message} /> : !detail ? <Loading text="Đang tải voucher..." /> : (
        <div className="space-y-6 text-sm">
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
          <DetailGrid rows={[
            ['Loại giảm', voucher.discountTypeLabel],
            ['Khách thấy', voucher.summary],
            ['Phạm vi', `${voucher.isPublic ? 'Mã công khai' : 'Cấp riêng'}${voucher.isCoupleOnly ? ' · chỉ cặp đôi' : ''}`],
            ['Thời gian', `${formatDateTime(voucher.startDate, { seconds: false })} → ${formatDateTime(voucher.endDate, { seconds: false })}`],
            voucher.linkedMilestones.length > 0 && ['Quà cột mốc', voucher.linkedMilestones.map((milestone) => milestone.milestoneName).join(', ')],
            voucher.locked && ['Khoá sửa', voucher.lockedReason],
          ]} />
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
  const voucherList = useListQuery({
    defaults: FILTER_DEFAULTS,
    fetcher: ({ couple, ...query }, options) => adminVoucherApi.search({ ...query, isCoupleOnly: couple || undefined }, options),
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
    if (!ok) return;
    toast.success(`${updated?.isActive ? 'Đã bật' : 'Đã tắt'} voucher ${updated?.code || voucher.code}`);
    load();
  };

  const cards = [
    { label: 'Tổng voucher', value: stats?.total, tone: 'text-gray-900' },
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
          <p className="text-sm text-gray-500 mt-1">Mã công khai, voucher cặp đôi và quà cột mốc. Voucher không bị xóa, chỉ bật/tắt; mã không đổi sau khi tạo.</p>
        </div>
        <button type="button" onClick={() => setEditing({ voucher: null })} className="btn-primary px-4 py-2.5 text-sm inline-flex items-center gap-2 self-start">
          <Plus className="w-4 h-4" /> Tạo voucher
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((card) => (
          <div key={card.label} className="bg-white rounded-2xl border border-gray-100 p-4">
            <p className="text-xs text-gray-500">{card.label}</p>
            <p className={`mt-1 text-2xl font-bold ${card.tone}`}>{card.value ?? '—'}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3 text-sm">
        <SearchBox {...voucherList.search} className="md:col-span-3 xl:col-span-2" placeholder="Tìm theo mã, tên voucher…" ariaLabel="Tìm voucher" />
        <select value={params.discountType} onChange={(event) => setParams({ discountType: event.target.value })} aria-label="Loại giảm" className="px-3 py-2 border border-gray-200 rounded-xl bg-white">
          <option value="">Tất cả loại giảm</option>
          {DISCOUNT_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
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
        <div className="flex gap-2">
          <select value={params.isActive} onChange={(event) => setParams({ isActive: event.target.value })} aria-label="Trạng thái" className="flex-1 px-3 py-2 border border-gray-200 rounded-xl bg-white">
            <option value="">Bật & tắt</option>
            <option value="true">Đang bật</option>
            <option value="false">Đã tắt</option>
          </select>
          <select value={params.couple} onChange={(event) => setParams({ couple: event.target.value })} aria-label="Cặp đôi" className="flex-1 px-3 py-2 border border-gray-200 rounded-xl bg-white">
            <option value="">Tất cả khách</option>
            <option value="true">Chỉ cặp đôi</option>
          </select>
          {hasFilters && (
            <button type="button" title="Xóa bộ lọc" aria-label="Xóa bộ lọc" onClick={() => setParams({ ...FILTER_DEFAULTS, keyword: '', sort: params.sort })}
              className="px-2 rounded-xl border border-gray-200 text-gray-500 hover:text-primary-600"><RotateCcw className="w-4 h-4" /></button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !list ? <Loading text="Đang tải voucher..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được voucher" message={error.message} onRetry={() => load()} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText={`Không có voucher nào${hasFilters ? ' khớp bộ lọc' : ''}`} icon={Ticket} onClear={voucherList.search.onClear} />
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full min-w-[1080px] text-sm">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <SortHeader field="code" label="ID" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3 font-medium">Tên</th>
                  <th className="px-4 py-3 font-medium">Loại</th>
                  <th className="px-4 py-3 font-medium">Điều kiện</th>
                  <th className="px-4 py-3 font-medium">Phạm vi</th>
                  <SortHeader field="endDate" label="Thời gian" sort={params.sort} onSort={onSort} first="desc" />
                  <SortHeader field="usedCount" label="Đã dùng" sort={params.sort} onSort={onSort} first="desc" align="right" />
                  <th className="px-4 py-3 font-medium text-right">Đã cấp</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((voucher) => {
                  const state = runState(voucher);
                  return (
                    <tr key={voucher.voucherId} className="align-top">
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => setViewing(voucher.voucherId)} className="font-mono font-semibold text-gray-900 hover:text-primary-600"><Highlight text={voucher.code} keyword={keyword} /></button>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs text-gray-700 w-48"><Highlight text={voucher.title} keyword={keyword} /></p>
                        {voucher.linkedMilestones.length > 0 && (
                          <p className="text-[11px] text-pink-600 mt-0.5">Quà cột mốc: {voucher.linkedMilestones.map((m) => m.milestoneName).join(', ')}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${TYPE_BADGE[voucher.discountType] || 'bg-gray-100 text-gray-600'}`}>{voucher.discountTypeLabel}</span>
                        <p className="text-sm font-semibold text-gray-900 mt-1">{valueText(voucher)}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600 w-56">{voucher.summary}</td>
                      <td className="px-4 py-3 text-xs space-y-1">
                        <span className={`block w-max px-2 py-0.5 rounded-full ${voucher.isPublic ? 'bg-violet-100 text-violet-700' : 'bg-gray-100 text-gray-600'}`}>
                          {voucher.isPublic ? 'Công khai' : 'Cấp riêng'}
                        </span>
                        {voucher.isCoupleOnly && <span className="block w-max px-2 py-0.5 rounded-full bg-pink-100 text-pink-700">Chỉ cặp đôi</span>}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600 whitespace-nowrap">{formatDate(voucher.startDate)}<br />→ {formatDate(voucher.endDate)}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">{voucher.usedCount}{voucher.usageLimit > 0 ? ` / ${voucher.usageLimit}` : ''}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {voucher.issuedCount}
                        {voucher.issuedCount > 0 && <p className="text-[11px] text-gray-400">{voucher.activeCount} còn hiệu lực</p>}
                      </td>
                      <td className="px-4 py-3"><span className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${state.className}`}>{state.label}</span></td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1">
                          <button type="button" onClick={() => setViewing(voucher.voucherId)} title="Chi tiết" aria-label={`Xem ${voucher.code}`}
                            className="p-2 rounded-lg text-gray-500 hover:text-primary-600 hover:bg-primary-50"><Eye className="w-4 h-4" /></button>
                          <button type="button" onClick={() => setEditing({ voucher })} title="Sửa" aria-label={`Sửa ${voucher.code}`}
                            className="p-2 rounded-lg text-gray-500 hover:text-primary-600 hover:bg-primary-50"><Pencil className="w-4 h-4" /></button>
                          <button type="button" onClick={() => toggleVoucher(voucher)} title={voucher.isActive ? 'Tắt' : 'Bật'} aria-label={voucher.isActive ? `Tắt ${voucher.code}` : `Bật ${voucher.code}`}
                            className={`p-2 rounded-lg hover:bg-gray-100 ${voucher.isActive ? 'text-green-600' : 'text-gray-400'}`}><Power className="w-4 h-4" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {list && !error && (
          <Pagination page={list.page} size={list.size} totalItems={list.totalItems} totalPages={list.totalPages} onPageChange={setPage} onSizeChange={setSize} />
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
      {viewing && (
        <VoucherDrawer key={viewing} voucherId={viewing} onClose={() => setViewing(null)}
          onEdit={(voucher) => { setViewing(null); setEditing({ voucher }); }} />
      )}
    </div>
  );
};

export default Vouchers;
