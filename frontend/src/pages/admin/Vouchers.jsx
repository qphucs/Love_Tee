import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, Pencil, Plus, Power, RotateCcw, Search } from 'lucide-react';
import { adminVoucherApi } from '../../services/adminApi';
import useAuth from '../../hooks/useAuth';
import { ROLES } from '../../utils/constants';
import AdminPagination from '../../components/admin/AdminPagination';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import Notice from '../../components/admin/Notice';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate } from '../../utils/formatDate';
import { DISCOUNT_TYPES } from '../../utils/loveRewardOptions';
import CreateVoucherModal from './CreateVoucherModal';

const PAGE_SIZE = 10;
const TYPE_BADGE = {
  percent: 'bg-pink-100 text-pink-700',
  fixed: 'bg-sky-100 text-sky-700',
  free_shipping: 'bg-emerald-100 text-emerald-700',
  gift: 'bg-amber-100 text-amber-700',
};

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

/** /admin/vouchers — voucher administration (manager / admin edit, POS staff read only). */
const Vouchers = () => {
  const { user } = useAuth();
  const canEdit = [ROLES.ADMIN, ROLES.MANAGER].includes(user?.role);
  const [filters, setFilters] = useState({ keyword: '', discountType: '', isActive: '', isPublic: '' });
  const [keywordInput, setKeywordInput] = useState('');
  const [page, setPage] = useState(0);
  const [list, setList] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [editing, setEditing] = useState(null); // { voucher | null }
  const [toggling, setToggling] = useState(null);
  const [toggleBusy, setToggleBusy] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    if (keywordInput.trim() === filters.keyword) return undefined;
    const timer = setTimeout(() => { setFilters((current) => ({ ...current, keyword: keywordInput.trim() })); setPage(0); }, 400);
    return () => clearTimeout(timer);
  }, [keywordInput, filters.keyword]);

  const load = useCallback(async ({ silent = false } = {}) => {
    const id = ++requestId.current;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [result, statistics] = await Promise.all([
        adminVoucherApi.search({ ...filters, page, size: PAGE_SIZE }),
        adminVoucherApi.getStats(),
      ]);
      if (id === requestId.current) {
        setList(result);
        setStats(statistics);
      }
    } catch (err) {
      if (id === requestId.current) setError(err);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    load();
  }, [load]);

  const changeFilter = (field) => (event) => {
    setFilters((current) => ({ ...current, [field]: event.target.value }));
    setPage(0);
  };

  const confirmToggle = async () => {
    setToggleBusy(true);
    try {
      const updated = await adminVoucherApi.setStatus(toggling.voucherId, !toggling.isActive);
      setNotice({ type: 'success', text: `${updated.code}: ${updated.isActive ? 'đã bật' : 'đã tắt'}` });
      load({ silent: true });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setToggleBusy(false);
      setToggling(null);
    }
  };

  const cards = [
    { label: 'Tổng voucher', value: stats?.total, tone: 'text-gray-900' },
    { label: 'Đang chạy', value: stats?.running, tone: 'text-green-600' },
    { label: 'Sắp hết hạn (≤ 7 ngày)', value: stats?.expiringSoon, tone: 'text-amber-600' },
    { label: 'Lượt đã dùng', value: stats?.totalUsed, tone: 'text-primary-600' },
  ];
  const items = list?.items || [];
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Voucher & ưu đãi</h2>
          <p className="text-sm text-gray-500 mt-1">Mã công khai, voucher cặp đôi và quà cột mốc. Voucher không bị xóa, chỉ bật/tắt.</p>
        </div>
        {canEdit && (
          <button type="button" onClick={() => setEditing({ voucher: null })} className="btn-primary px-4 py-2.5 text-sm inline-flex items-center gap-2 self-start">
            <Plus className="w-4 h-4" /> Tạo voucher
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((card) => (
          <div key={card.label} className="bg-white rounded-2xl border border-gray-100 p-4">
            <p className="text-xs text-gray-500">{card.label}</p>
            <p className={`mt-1 text-2xl font-bold ${card.tone}`}>{card.value ?? '—'}</p>
          </div>
        ))}
      </div>

      <Notice notice={notice} onClose={() => setNotice(null)} />

      <div className="bg-white rounded-2xl border border-gray-100 p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 text-sm">
        <div className="relative xl:col-span-2">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Mã hoặc tên voucher"
            aria-label="Tìm voucher" className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-200" />
        </div>
        <select value={filters.discountType} onChange={changeFilter('discountType')} aria-label="Loại giảm" className="px-3 py-2 border border-gray-200 rounded-xl bg-white">
          <option value="">Mọi loại giảm</option>
          {DISCOUNT_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
        </select>
        <select value={filters.isPublic} onChange={changeFilter('isPublic')} aria-label="Phạm vi" className="px-3 py-2 border border-gray-200 rounded-xl bg-white">
          <option value="">Công khai & cấp riêng</option>
          <option value="true">Mã công khai</option>
          <option value="false">Cấp riêng</option>
        </select>
        <div className="flex gap-2">
          <select value={filters.isActive} onChange={changeFilter('isActive')} aria-label="Trạng thái" className="flex-1 px-3 py-2 border border-gray-200 rounded-xl bg-white">
            <option value="">Mọi trạng thái</option>
            <option value="true">Đang bật</option>
            <option value="false">Đã tắt</option>
          </select>
          {hasFilters && (
            <button type="button" title="Xóa bộ lọc" aria-label="Xóa bộ lọc" onClick={() => { setKeywordInput(''); setFilters({ keyword: '', discountType: '', isActive: '', isPublic: '' }); setPage(0); }}
              className="px-2 rounded-xl border border-gray-200 text-gray-500 hover:text-primary-600"><RotateCcw className="w-4 h-4" /></button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !list ? <Loading text="Đang tải voucher..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được voucher" message={error.message} onRetry={() => load()} /></div>
        ) : items.length === 0 ? (
          <p className="text-center text-sm text-gray-500 py-16">Không có voucher nào{hasFilters ? ' khớp bộ lọc' : ''}.</p>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full min-w-[1080px] text-sm">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Mã / tên</th>
                  <th className="px-4 py-3 font-medium">Loại</th>
                  <th className="px-4 py-3 font-medium">Điều kiện</th>
                  <th className="px-4 py-3 font-medium">Phạm vi</th>
                  <th className="px-4 py-3 font-medium">Thời gian</th>
                  <th className="px-4 py-3 font-medium text-right">Đã dùng</th>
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
                        <p className="font-mono font-semibold text-gray-900">{voucher.code}</p>
                        <p className="text-xs text-gray-500 w-48">{voucher.title}</p>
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
                          <button type="button" onClick={() => setEditing({ voucher })} title={canEdit ? 'Sửa' : 'Xem'} aria-label={canEdit ? `Sửa ${voucher.code}` : `Xem ${voucher.code}`}
                            className="p-2 rounded-lg text-gray-500 hover:text-primary-600 hover:bg-primary-50">
                            {canEdit ? <Pencil className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                          {canEdit && (
                            <button type="button" onClick={() => setToggling(voucher)} title={voucher.isActive ? 'Tắt' : 'Bật'} aria-label={voucher.isActive ? `Tắt ${voucher.code}` : `Bật ${voucher.code}`}
                              className={`p-2 rounded-lg hover:bg-gray-100 ${voucher.isActive ? 'text-green-600' : 'text-gray-400'}`}>
                              <Power className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {list && (
          <AdminPagination page={list.page} pageSize={list.size} totalItems={list.totalItems} totalPages={list.totalPages}
            onPageChange={setPage} itemLabel="voucher" />
        )}
      </div>

      <CreateVoucherModal
        open={Boolean(editing)}
        voucher={editing?.voucher || null}
        readOnly={!canEdit}
        onClose={() => setEditing(null)}
        onSaved={(saved, text) => {
          setEditing(null);
          setNotice({ type: 'success', text: `${text} ${saved.code}` });
          load({ silent: true });
        }}
      />
      <ConfirmDialog
        open={Boolean(toggling)}
        title={toggling?.isActive ? `Tắt voucher ${toggling?.code}?` : `Bật voucher ${toggling?.code}?`}
        message={toggling?.isActive
          ? 'Khách sẽ không dùng được voucher này nữa. Voucher đang là quà của cột mốc đang bật thì không tắt được.'
          : 'Voucher sẽ dùng được trong khoảng thời gian đã đặt.'}
        confirmText={toggling?.isActive ? 'Tắt voucher' : 'Bật voucher'}
        danger={toggling?.isActive}
        loading={toggleBusy}
        onCancel={() => setToggling(null)}
        onConfirm={confirmToggle}
      />
    </div>
  );
};

export default Vouchers;
