import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { CalendarHeart, ChevronRight, Coins, Eye, Gift, HeartCrack, PartyPopper, Pencil, Plus, Power, Ticket } from 'lucide-react';
import { adminCoupleApi, adminMilestoneApi } from '../../services/adminApi';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import useListQuery from '../../hooks/useListQuery';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import SearchBox from '../../components/shared/SearchBox';
import DateRangeFilter from '../../components/shared/DateRangeFilter';
import { dateRangeParams } from '../../utils/dateRange';
import Highlight from '../../components/shared/Highlight';
import NoResults from '../../components/shared/NoResults';
import { formatDate } from '../../utils/formatDate';
import { CellStack, MobileCard } from '../../components/ui';
import { REWARD_TYPES } from '../../utils/loveRewardOptions';
import MilestoneFormModal from './milestone/MilestoneFormModal';
import MilestoneCouplesModal from './milestone/MilestoneCouplesModal';
import CoupleDrawer from './milestone/CoupleDrawer';
import GiftsTab from './milestone/GiftsTab';
import AnniversaryTab from './milestone/AnniversaryTab';
import LoveCounterText from './milestone/LoveCounterText';
import { COUPLE_STATUS } from './milestone/coupleStatus';

const REWARD_ICON = { voucher: Ticket, points: Coins, gift: Gift };

const COUPLE_DOT = { active: 'bg-pink-500', pending: 'bg-amber-500', declined: 'bg-red-500' };
/** Couple status: pill with a dot. */
const CouplePill = ({ status }) => {
  const state = COUPLE_STATUS[status] || { label: status, className: 'bg-gray-100 text-gray-600' };
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${state.className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${COUPLE_DOT[status] || 'bg-gray-400'}`} aria-hidden="true" />
      {state.label}
    </span>
  );
};

/** Milestones tab: by number of days, with code, reward, counts and on/off; server paging and filters in the URL. */
const MilestonesTab = () => {
  const milestoneList = useListQuery({
    defaults: { status: '', rewardType: '', sort: '', from: '', to: '' },
    prefix: 'ms',
    fetcher: ({ from, to, ...query }, options) => adminMilestoneApi.list({ ...query, ...dateRangeParams(from, to) }, options),
  });
  const { params, setParams, setPage, setSize, result: list, loading, error, keyword, reload: load } = milestoneList;
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null); // { milestone | null }
  const [viewing, setViewing] = useState(null); // milestone id of the detail

  const toggleMilestone = async (milestone) => {
    let updated = null;
    const ok = await confirm({
      title: milestone.isActive ? `Tắt cột mốc ${milestone.milestoneCode}?` : `Bật cột mốc ${milestone.milestoneCode}?`,
      message: milestone.isActive
        ? `"${milestone.milestoneName}": cặp đôi sẽ không đạt thêm cột mốc này. Phần thưởng đã đạt nhưng chưa nhận vẫn nhận được.`
        : `"${milestone.milestoneName}": các cặp đôi đủ số ngày sẽ đạt cột mốc này (kể cả nhận bù).`,
      confirmText: milestone.isActive ? 'Tắt cột mốc' : 'Bật cột mốc',
      tone: milestone.isActive ? 'danger' : 'default',
      onConfirm: async () => { updated = await adminMilestoneApi.setStatus(milestone.milestoneId, !milestone.isActive); },
    });
    if (!ok) return;
    toast.success(`${updated?.isActive ? 'Đã bật' : 'Đã tắt'} cột mốc ${milestone.milestoneCode} ${milestone.milestoneName}`);
    load();
  };

  const milestones = list?.items || [];
  return (
    <div className="list-body space-y-5">
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col lg:flex-row lg:flex-wrap gap-3 text-sm">
        <SearchBox {...milestoneList.search} className="flex-1" placeholder="Tìm theo mã, tên cột mốc…" ariaLabel="Tìm cột mốc" />
        <select value={params.rewardType} onChange={(event) => setParams({ rewardType: event.target.value })} aria-label="Loại phần thưởng" className="px-3 py-2 border border-gray-200 rounded-xl bg-white">
          <option value="">Tất cả phần thưởng</option>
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
        <DateRangeFilter from={params.from} to={params.to} onChange={setParams} label="Ngày tạo" />
        <button type="button" onClick={() => setEditing({ milestone: null })} className="btn-primary px-4 py-2 text-sm inline-flex items-center gap-2 justify-center">
          <Plus className="w-4 h-4" /> Tạo cột mốc
        </button>
      </div>

      <div className="list-card"><div className="list-scroll">
      {loading && !list ? <Loading text="Đang tải cột mốc..." /> : error ? (
        <ErrorState title="Không tải được cột mốc" message={error.message} onRetry={() => load()} />
      ) : milestones.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100">
          <NoResults keyword={keyword} emptyText="Không có cột mốc nào" icon={CalendarHeart} onClear={milestoneList.search.onClear} />
        </div>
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
                      <button type="button" onClick={() => setViewing(milestone.milestoneId)} className="font-semibold text-gray-900 hover:text-primary-600 text-left"><Highlight text={milestone.milestoneName} keyword={keyword} /></button>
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
                      <button type="button" onClick={() => toggleMilestone(milestone)} aria-label={milestone.isActive ? `Tắt ${milestone.milestoneName}` : `Bật ${milestone.milestoneName}`}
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
      </div></div>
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
          toast.success(`${text} ${saved.milestoneCode} ${saved.milestoneName}`);
          load();
        }}
      />
    </div>
  );
};

/** Couples tab: every couple with its love-day counter ticking in real time; detail in a drawer. */
const CouplesTab = () => {
  const coupleList = useListQuery({
    defaults: { status: '', from: '', to: '' },
    prefix: 'cp',
    fetcher: ({ from, to, ...query }, options) => adminCoupleApi.search({ ...query, ...dateRangeParams(from, to) }, options),
  });
  const { params, setParams, setPage, setSize, result: list, loading, error, keyword, reload: load } = coupleList;
  const [selected, setSelected] = useState(null);

  const items = list?.items || [];
  return (
    <div className="list-body space-y-5">
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col sm:flex-row sm:flex-wrap gap-3 text-sm">
        <SearchBox {...coupleList.search} className="flex-1" placeholder="Tìm theo tên cặp đôi, tên / SĐT / mã khách…" ariaLabel="Tìm cặp đôi" />
        <select value={params.status} onChange={(event) => setParams({ status: event.target.value })} aria-label="Trạng thái cặp đôi" className="px-3 py-2 border border-gray-200 rounded-xl bg-white">
          <option value="">Tất cả trạng thái</option>
          {Object.entries(COUPLE_STATUS).map(([code, item]) => <option key={code} value={code}>{item.label}</option>)}
        </select>
        <DateRangeFilter from={params.from} to={params.to} onChange={setParams} label="Ngày tạo cặp đôi" />
      </div>
      <div className="list-card bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !list ? <Loading text="Đang tải cặp đôi..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được cặp đôi" message={error.message} onRetry={load} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText="Không có cặp đôi nào" icon={HeartCrack} onClear={coupleList.search.onClear} />
        ) : (
          <div className={`list-fill ${loading ? 'opacity-60' : ''}`}>
            <ul className="md:hidden space-y-2 p-3 bg-warm-50/60">
              {items.map((couple) => (
                <li key={couple.coupleId}>
                  <MobileCard active={couple.coupleId === selected} onClick={() => setSelected(couple.coupleId)}
                    code={couple.coupleName || `Cặp đôi #${couple.coupleId}`}
                    status={<CouplePill status={couple.status} />}
                    title={[couple.owner?.fullName, couple.partner?.fullName].filter(Boolean).join(' & ') || '—'}
                    subtitle={couple.pairedAt ? `từ ${formatDate(couple.pairedAt)}` : 'Chưa bắt đầu'}
                    amount={<LoveCounterText pairedAt={couple.pairedAt} serverNow={couple.serverNow} endedAt={couple.endedAt} />} />
                </li>
              ))}
            </ul>
            <div className="list-scroll hidden md:block overflow-x-auto">
            <table className="w-full table-fixed text-sm min-w-[680px]">
              <colgroup><col className="w-[38%]" /><col className="w-[20%]" /><col className="w-[18%]" /><col className="w-[18%]" /><col className="w-12" /></colgroup>
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Cặp đôi</th>
                  <th className="px-4 py-3 font-medium">Đã yêu</th>
                  <th className="px-4 py-3 font-medium text-right">Cột mốc</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <th className="px-2 py-3"><span className="sr-only">Mở chi tiết</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((couple) => {
                  const open = couple.coupleId === selected;
                  const member = (person) => (person ? <><Highlight text={person.fullName} keyword={keyword} /> · <Highlight text={person.phone} keyword={keyword} /></> : '—');
                  return (
                    <tr key={couple.coupleId} onClick={() => setSelected(couple.coupleId)}
                      className={`cursor-pointer ${open ? 'bg-primary-50' : 'hover:bg-gray-50'}`}>
                      <td className="px-4 py-3">
                        <CellStack
                          primary={<span className="font-semibold">{couple.coupleName ? <Highlight text={couple.coupleName} keyword={keyword} /> : `Cặp đôi #${couple.coupleId}`}</span>}
                          secondary={<>{member(couple.owner)} & {member(couple.partner)}</>} />
                      </td>
                      <td className="px-4 py-3">
                        <CellStack
                          primary={<span className="font-semibold"><LoveCounterText pairedAt={couple.pairedAt} serverNow={couple.serverNow} endedAt={couple.endedAt} /></span>}
                          secondary={couple.pairedAt ? `từ ${formatDate(couple.pairedAt)}` : 'Chưa bắt đầu'} />
                      </td>
                      <td className="px-4 py-3">
                        <CellStack align="right" primary={`${couple.achievedCount} đã đạt`} secondary={`${couple.claimedCount} đã nhận quà`} />
                      </td>
                      <td className="px-4 py-3"><CouplePill status={couple.status} /></td>
                      <td className="px-2 py-3 text-right">
                        <button type="button" aria-label={`Mở chi tiết cặp đôi ${couple.coupleName || couple.coupleId}`}
                          onClick={(event) => { event.stopPropagation(); setSelected(couple.coupleId); }}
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
        {list && !error && <Pagination page={list.page} size={list.size} totalItems={list.totalItems} totalPages={list.totalPages} onPageChange={setPage} onSizeChange={setSize} />}
      </div>
      {selected && <CoupleDrawer key={selected} coupleId={selected} onClose={() => setSelected(null)} />}
    </div>
  );
};

/** /admin/couples — couples in love, with their live love-day counter (admin). */
export const CouplesPage = () => (
  <div className="list-page space-y-5">
    <div>
      <h2 className="text-xl font-bold text-gray-900">Cặp đôi đang yêu</h2>
      <p className="text-sm text-gray-500 mt-1">Ngày yêu tính từ lúc hai người ghép đôi (đến từng giây), không ai chỉnh sửa được.</p>
    </div>
    <CouplesTab />
  </div>
);

/** /admin/milestones — Love Day milestones, anniversaries and gifts to hand over (admin). */
const LoveMilestone = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = ['anniversaries', 'gifts'].includes(searchParams.get('tab')) ? searchParams.get('tab') : 'milestones';
  if (searchParams.get('tab') === 'couples') return <Navigate to="/admin/couples" replace />;

  return (
    <div className="list-page space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Love Milestone</h2>
        <p className="text-sm text-gray-500 mt-1">Quà tặng theo số ngày yêu. Mã cột mốc tự sinh; cột mốc không xoá, chỉ bật/tắt.</p>
      </div>
      <div role="tablist" className="flex gap-2">
        {[{ key: 'milestones', label: 'Cột mốc', icon: CalendarHeart },
          { key: 'anniversaries', label: 'Lịch kỷ niệm', icon: PartyPopper },
          { key: 'gifts', label: 'Quà cần trao', icon: Gift }].map(({ key, label, icon: Icon }) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key}
            onClick={() => setSearchParams(key === 'milestones' ? {} : { tab: key })}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium ${tab === key ? 'bg-primary-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>
      {tab === 'milestones' ? <MilestonesTab />
        : tab === 'anniversaries' ? <AnniversaryTab /> : <GiftsTab canEdit />}
    </div>
  );
};

export default LoveMilestone;
