import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarHeart, Coins, Eye, Gift, Heart, Pencil, Plus, Power, Search, Ticket } from 'lucide-react';
import { adminCoupleApi, adminMilestoneApi } from '../../services/adminApi';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import Notice from '../../components/admin/Notice';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import useListParams, { useDebouncedSearch } from '../../hooks/useListParams';
import { formatDateTime } from '../../utils/formatDate';
import { REWARD_TYPES } from '../../utils/loveRewardOptions';
import MilestoneFormModal from './milestone/MilestoneFormModal';
import MilestoneCouplesModal from './milestone/MilestoneCouplesModal';
import CoupleDrawer from './milestone/CoupleDrawer';
import GiftsTab from './milestone/GiftsTab';
import LoveCounterText from './milestone/LoveCounterText';
import { COUPLE_STATUS } from './milestone/coupleStatus';

const REWARD_ICON = { voucher: Ticket, points: Coins, gift: Gift };

/** Milestones tab: by number of days, with code, reward, counts and on/off; server paging and filters in the URL. */
const MilestonesTab = ({ onNotice }) => {
  const { params, page, size, setParams, setPage, setSize } = useListParams({ keyword: '', status: '', rewardType: '', sort: '' }, { prefix: 'ms' });
  const applyKeyword = useCallback((keyword) => setParams({ keyword }), [setParams]);
  const [keywordInput, setKeywordInput] = useDebouncedSearch(params.keyword, applyKeyword);
  const [list, setList] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // { milestone | null }
  const [viewing, setViewing] = useState(null); // milestone id of the detail
  const [toggling, setToggling] = useState(null);
  const [toggleBusy, setToggleBusy] = useState(false);
  const requestId = useRef(0);

  const load = useCallback(async ({ silent = false } = {}) => {
    const id = ++requestId.current;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const result = await adminMilestoneApi.list({ ...params, page, size });
      if (id === requestId.current) setList(result);
    } catch (err) {
      if (id === requestId.current) setError(err);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [params, page, size]);

  useEffect(() => {
    load();
  }, [load]);

  const confirmToggle = async () => {
    setToggleBusy(true);
    try {
      const updated = await adminMilestoneApi.setStatus(toggling.milestoneId, !toggling.isActive);
      onNotice({ type: 'success', text: `${updated.milestoneCode} ${updated.milestoneName}: ${updated.isActive ? 'đã bật' : 'đã tắt'}` });
      load({ silent: true });
    } catch (err) {
      onNotice({ type: 'error', text: err.message });
    } finally {
      setToggleBusy(false);
      setToggling(null);
    }
  };

  const milestones = list?.items || [];
  return (
    <>
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col lg:flex-row gap-3 text-sm">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Mã hoặc tên cột mốc"
            aria-label="Tìm cột mốc" className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-200" />
        </div>
        <select value={params.rewardType} onChange={(event) => setParams({ rewardType: event.target.value })} aria-label="Loại phần thưởng" className="px-3 py-2 border border-gray-200 rounded-xl bg-white">
          <option value="">Mọi phần thưởng</option>
          {REWARD_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
        </select>
        <select value={params.status} onChange={(event) => setParams({ status: event.target.value })} aria-label="Trạng thái" className="px-3 py-2 border border-gray-200 rounded-xl bg-white">
          <option value="">Bật & tắt</option>
          <option value="active">Đang bật</option>
          <option value="inactive">Đã tắt</option>
        </select>
        <select value={params.sort} onChange={(event) => setParams({ sort: event.target.value })} aria-label="Sắp xếp" className="px-3 py-2 border border-gray-200 rounded-xl bg-white">
          <option value="">Số ngày tăng dần</option>
          <option value="days,desc">Số ngày giảm dần</option>
          <option value="code,asc">Mã cột mốc</option>
          <option value="name,asc">Tên A–Z</option>
        </select>
        <button type="button" onClick={() => setEditing({ milestone: null })} className="btn-primary px-4 py-2 text-sm inline-flex items-center gap-2 justify-center">
          <Plus className="w-4 h-4" /> Tạo cột mốc
        </button>
      </div>

      {loading && !list ? <Loading text="Đang tải cột mốc..." /> : error ? (
        <ErrorState title="Không tải được cột mốc" message={error.message} onRetry={() => load()} />
      ) : milestones.length === 0 ? (
        <p className="text-center text-sm text-gray-500 py-16 bg-white rounded-2xl border border-gray-100">Không có cột mốc nào.</p>
      ) : (
        <ol className={`relative space-y-3 before:absolute before:left-[27px] before:top-6 before:bottom-6 before:w-0.5 before:bg-pinky-100 ${loading ? 'opacity-60' : ''}`}>
          {milestones.map((milestone) => {
            const Icon = REWARD_ICON[milestone.rewardType] || Gift;
            return (
              <li key={milestone.milestoneId} className="relative flex gap-4">
                <span className={`relative z-10 w-14 h-14 shrink-0 rounded-2xl flex flex-col items-center justify-center shadow-sm ${milestone.isActive ? 'bg-primary-500 text-white' : 'bg-gray-200 text-gray-500'}`}>
                  <span className="text-base font-bold leading-none">{milestone.requiredDays}</span>
                  <span className="text-[10px]">ngày</span>
                </span>
                <div className={`flex-1 min-w-0 bg-white rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${milestone.isActive ? 'border-gray-100' : 'border-dashed border-gray-200 opacity-70'}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-gray-500">{milestone.milestoneCode}</span>
                      <button type="button" onClick={() => setViewing(milestone.milestoneId)} className="font-semibold text-gray-900 hover:text-primary-600 text-left">{milestone.milestoneName}</button>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-pinky-50 text-xs text-primary-700"><Icon className="w-3 h-3" /> {milestone.rewardTypeLabel}</span>
                      {!milestone.isActive && <span className="px-2 py-0.5 rounded-full bg-gray-100 text-xs text-gray-500">Đã tắt</span>}
                    </div>
                    <p className="text-sm text-gray-600">{milestone.rewardSummary}</p>
                    {milestone.voucher && (
                      <p className="text-xs text-gray-500">Voucher <span className="font-mono">{milestone.voucher.code}</span>{milestone.voucher.isActive ? '' : ' (đang tắt)'}{milestone.voucher.isPublic ? ' · mã công khai' : ''}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-4 text-xs text-gray-500">
                    <span className="text-center"><span className="block text-lg font-bold text-gray-900">{milestone.achievedCount}</span>đã đạt</span>
                    <span className="text-center"><span className="block text-lg font-bold text-emerald-600">{milestone.claimedCount}</span>đã nhận</span>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => setViewing(milestone.milestoneId)} aria-label={`Chi tiết ${milestone.milestoneName}`}
                        title="Chi tiết, cặp đôi đã đạt / đã nhận" className="p-2 rounded-lg text-gray-500 hover:text-primary-600 hover:bg-primary-50">
                        <Eye className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => setEditing({ milestone })} aria-label={`Sửa ${milestone.milestoneName}`}
                        className="p-2 rounded-lg text-gray-500 hover:text-primary-600 hover:bg-primary-50">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => setToggling(milestone)} aria-label={milestone.isActive ? `Tắt ${milestone.milestoneName}` : `Bật ${milestone.milestoneName}`}
                        className={`p-2 rounded-lg hover:bg-gray-100 ${milestone.isActive ? 'text-green-600' : 'text-gray-400'}`}>
                        <Power className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {list && !error && (
        <div className="bg-white rounded-2xl border border-gray-100">
          <Pagination page={list.page} size={list.size} totalItems={list.totalItems} totalPages={list.totalPages} onPageChange={setPage} onSizeChange={setSize} className="border-t-0" />
        </div>
      )}

      <MilestoneCouplesModal milestoneId={viewing} onClose={() => setViewing(null)}
        onEdit={(milestone) => { setViewing(null); setEditing({ milestone }); }} />
      <MilestoneFormModal
        open={Boolean(editing)}
        milestone={editing?.milestone || null}
        onClose={() => setEditing(null)}
        onSaved={(saved, text) => {
          setEditing(null);
          onNotice({ type: 'success', text: `${text}: ${saved.milestoneCode} ${saved.milestoneName}` });
          load({ silent: true });
        }}
      />
      <ConfirmDialog
        open={Boolean(toggling)}
        title={toggling?.isActive ? `Tắt cột mốc ${toggling?.milestoneName}?` : `Bật cột mốc ${toggling?.milestoneName}?`}
        message={toggling?.isActive
          ? 'Cặp đôi sẽ không đạt thêm cột mốc này. Phần thưởng đã đạt nhưng chưa nhận vẫn nhận được.'
          : 'Các cặp đôi đủ số ngày sẽ đạt cột mốc này (kể cả nhận bù).'}
        confirmText={toggling?.isActive ? 'Tắt' : 'Bật'}
        danger={toggling?.isActive}
        loading={toggleBusy}
        onCancel={() => setToggling(null)}
        onConfirm={confirmToggle}
      />
    </>
  );
};

/** Couples tab: every couple with its love-day counter ticking in real time; detail in a drawer. */
const CouplesTab = () => {
  const { params, page, size, setParams, setPage, setSize } = useListParams({ keyword: '', status: '' }, { prefix: 'cp' });
  const applyKeyword = useCallback((keyword) => setParams({ keyword }), [setParams]);
  const [keywordInput, setKeywordInput] = useDebouncedSearch(params.keyword, applyKeyword);
  const [list, setList] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const result = await adminCoupleApi.search({ ...params, page, size });
      if (id === requestId.current) setList(result);
    } catch (err) {
      if (id === requestId.current) setError(err);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [params, page, size]);

  useEffect(() => {
    load();
  }, [load]);

  const items = list?.items || [];
  return (
    <>
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col sm:flex-row gap-3 text-sm">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Tên cặp đôi, tên / SĐT / mã khách"
            aria-label="Tìm cặp đôi" className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-200" />
        </div>
        <select value={params.status} onChange={(event) => setParams({ status: event.target.value })} aria-label="Trạng thái cặp đôi" className="px-3 py-2 border border-gray-200 rounded-xl bg-white">
          <option value="">Mọi trạng thái</option>
          {Object.entries(COUPLE_STATUS).map(([code, item]) => <option key={code} value={code}>{item.label}</option>)}
        </select>
      </div>
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !list ? <Loading text="Đang tải cặp đôi..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được cặp đôi" message={error.message} onRetry={load} /></div>
        ) : items.length === 0 ? (
          <p className="text-center text-sm text-gray-500 py-16">Không có cặp đôi nào.</p>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Cặp đôi</th>
                  <th className="px-4 py-3 font-medium">Thành viên</th>
                  <th className="px-4 py-3 font-medium">Bên nhau từ</th>
                  <th className="px-4 py-3 font-medium text-right">Đã yêu</th>
                  <th className="px-4 py-3 font-medium text-right">Điểm</th>
                  <th className="px-4 py-3 font-medium text-right">Cột mốc</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((couple) => {
                  const state = COUPLE_STATUS[couple.status] || { label: couple.status, className: 'bg-gray-100 text-gray-600' };
                  return (
                    <tr key={couple.coupleId} onClick={() => setSelected(couple.coupleId)} className="cursor-pointer hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <button type="button" onClick={(event) => { event.stopPropagation(); setSelected(couple.coupleId); }} className="font-semibold text-gray-900 hover:text-primary-600 text-left">
                          {couple.coupleName || `Cặp đôi #${couple.coupleId}`}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600">
                        <p>{couple.owner?.fullName} · {couple.owner?.phone}</p>
                        <p>{couple.partner ? `${couple.partner.fullName} · ${couple.partner.phone}` : '—'}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {couple.pairedAt ? formatDateTime(couple.pairedAt) : '—'}
                        <p className="text-xs text-gray-400">Tạo lúc {formatDateTime(couple.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                        <LoveCounterText pairedAt={couple.pairedAt} serverNow={couple.serverNow} endedAt={couple.endedAt} />
                      </td>
                      <td className="px-4 py-3 text-right">{couple.sharedPoints}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">{couple.claimedCount}/{couple.achievedCount}</td>
                      <td className="px-4 py-3"><span className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${state.className}`}>{state.label}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {list && !error && <Pagination page={list.page} size={list.size} totalItems={list.totalItems} totalPages={list.totalPages} onPageChange={setPage} onSizeChange={setSize} />}
      </div>
      {selected && <CoupleDrawer key={selected} coupleId={selected} onClose={() => setSelected(null)} />}
    </>
  );
};

/** /admin/milestones — Love Day milestones, couples and gifts to hand over (admin). */
const LoveMilestone = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = ['couples', 'gifts'].includes(searchParams.get('tab')) ? searchParams.get('tab') : 'milestones';
  const [notice, setNotice] = useState(null);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Love Milestone</h2>
        <p className="text-sm text-gray-500 mt-1">Quà tặng theo số ngày yêu. Ngày yêu tính từ lúc hai người ghép đôi (đến từng giây), không ai chỉnh sửa được. Mã cột mốc tự sinh; cột mốc không xoá, chỉ bật/tắt.</p>
      </div>
      <div role="tablist" className="flex gap-2">
        {[{ key: 'milestones', label: 'Cột mốc', icon: CalendarHeart }, { key: 'couples', label: 'Cặp đôi', icon: Heart },
          { key: 'gifts', label: 'Quà cần trao', icon: Gift }].map(({ key, label, icon: Icon }) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key}
            onClick={() => setSearchParams(key === 'milestones' ? {} : { tab: key })}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium ${tab === key ? 'bg-primary-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>
      <Notice notice={notice} onClose={() => setNotice(null)} />
      {tab === 'milestones' ? <MilestonesTab onNotice={setNotice} />
        : tab === 'couples' ? <CouplesTab /> : <GiftsTab canEdit onNotice={setNotice} />}
    </div>
  );
};

export default LoveMilestone;
