import { useEffect, useState } from 'react';
import { Pencil } from 'lucide-react';
import Drawer, { DetailGrid } from '../../../components/admin/Drawer';
import Loading from '../../../components/shared/Loading';
import ErrorState from '../../../components/shared/ErrorState';
import NoResults from '../../../components/shared/NoResults';
import Pagination from '../../../components/shared/Pagination';
import SearchBox from '../../../components/shared/SearchBox';
import DateRangeFilter from '../../../components/shared/DateRangeFilter';
import usePaged from '../../../hooks/usePaged';
import useLocalSearch from '../../../hooks/useLocalSearch';
import { adminMilestoneApi } from '../../../services/adminApi';
import { dateRangeParams } from '../../../utils/dateRange';
import { formatDateTime } from '../../../utils/formatDate';
import { COUPLE_STATUS, REWARD_STATUS } from './coupleStatus';

/** Couples that reached the milestone and the state of their reward, page by page. */
const MilestoneCouples = ({ milestoneId }) => {
  // filters: couple / member name, code or phone (search), the day the milestone was reached (date range)
  const search = useLocalSearch();
  const [range, setRange] = useState({ from: '', to: '' });
  const { result, error, setPage, setSize } = usePaged(
    (page, size) => adminMilestoneApi.couples(milestoneId, {
      page, size, keyword: search.keyword || undefined, ...dateRangeParams(range.from, range.to),
    }),
    JSON.stringify([milestoneId, search.keyword, range.from, range.to]),
  );
  const filtered = Boolean(search.keyword || range.from || range.to);

  let body;
  if (error) body = <ErrorState title="Không tải được danh sách" message={error.message} />;
  else if (!result) body = <Loading text="Đang tải cặp đôi..." />;
  else if (!result.items.length) {
    body = filtered
      ? <NoResults keyword={search.keyword} emptyText="Không có cặp đôi nào khớp bộ lọc" onClear={search.search.onClear} />
      : <p className="py-6 text-center text-sm text-gray-500">Chưa có cặp đôi nào đạt cột mốc này.</p>;
  } else body = <CouplesTable result={result} setPage={setPage} setSize={setSize} />;

  return (
    <div className="space-y-3">
      <div className="flex flex-col lg:flex-row gap-3">
        <SearchBox {...search.search} className="flex-1" placeholder="Tên cặp đôi, tên / SĐT / mã khách…" ariaLabel="Tìm cặp đôi đạt cột mốc" />
        <DateRangeFilter from={range.from} to={range.to} onChange={setRange} label="Ngày đạt cột mốc" />
      </div>
      <div className={result && !error && search.search.pending ? 'opacity-60' : ''}>{body}</div>
    </div>
  );
};

const CouplesTable = ({ result, setPage, setSize }) => (
    <div className="border border-gray-100 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[520px]">
          <thead className="bg-gray-50 text-gray-500 text-left">
            <tr>
              <th className="px-3 py-2 font-medium">ID</th>
              <th className="px-3 py-2 font-medium">Cặp đôi</th>
              <th className="px-3 py-2 font-medium">Đạt lúc</th>
              <th className="px-3 py-2 font-medium">Phần thưởng</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {result.items.map((row) => {
              const couple = COUPLE_STATUS[row.coupleStatus];
              return (
                <tr key={row.rewardId}>
                  <td className="px-3 py-2 font-mono text-xs text-gray-600">{row.coupleId}</td>
                  <td className="px-3 py-2">
                    <p className="font-semibold text-gray-900">{row.coupleName || `Cặp đôi #${row.coupleId}`}</p>
                    <p className="text-xs text-gray-500">{row.owner?.fullName}{row.partner ? ` & ${row.partner.fullName}` : ''}</p>
                    {couple && row.coupleStatus !== 'active' && <p className="text-xs text-gray-400">{couple.label}</p>}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(row.achievedAt)}</td>
                  <td className="px-3 py-2 text-xs">
                    <p className="font-semibold text-gray-700">{REWARD_STATUS[row.rewardStatus] || row.rewardStatus}</p>
                    {row.claimedAt && <p className="text-gray-500">Nhận lúc {formatDateTime(row.claimedAt)}</p>}
                    {row.fulfilledAt && <p className="text-emerald-600">Đã trao {formatDateTime(row.fulfilledAt)}</p>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages} onPageChange={setPage} onSizeChange={setSize} />
    </div>
);

/** Milestone detail: code, days, reward, counts, dates and the couples that reached it (eye icon of the list). */
const MilestoneCouplesModal = ({ milestoneId, onClose, onEdit }) => {
  const [milestone, setMilestone] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!milestoneId) return undefined;
    let cancelled = false;
    setMilestone(null);
    setError(null);
    adminMilestoneApi.get(milestoneId).then((data) => { if (!cancelled) setMilestone(data); }).catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [milestoneId]);

  return (
    <Drawer open={Boolean(milestoneId)} onClose={onClose}
      title={milestone ? `${milestone.milestoneCode} · ${milestone.milestoneName}` : 'Cột mốc'}
      badge={milestone && (milestone.isActive
        ? <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700">Đang bật</span>
        : <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-500">Đã tắt</span>)}
      actions={milestone && onEdit && (
        <button type="button" onClick={() => onEdit(milestone)} className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm inline-flex items-center gap-1 hover:bg-gray-50">
          <Pencil className="w-4 h-4" /> Sửa
        </button>
      )}>
      {error ? <ErrorState title="Không tải được cột mốc" message={error.message} /> : !milestone ? <Loading text="Đang tải cột mốc..." /> : (
        <div className="space-y-6 text-sm">
          <DetailGrid rows={[
            ['Mã', <span key="code" className="font-mono">{milestone.milestoneCode}</span>],
            ['Số ngày yêu', `${milestone.requiredDays} ngày`],
            ['Phần thưởng', `${milestone.rewardTypeLabel}: ${milestone.rewardSummary}`],
            milestone.voucher && ['Voucher', `${milestone.voucher.code}${milestone.voucher.isActive ? '' : ' (đang tắt)'}`],
            ['Mô tả', milestone.description],
            ['Đã đạt / đã nhận', `${milestone.achievedCount} / ${milestone.claimedCount}`],
            milestone.locked && ['Khoá sửa', 'Đã có cặp đôi đạt: không đổi được số ngày và phần thưởng'],
            ['Ngày tạo', formatDateTime(milestone.createdAt, { seconds: false })],
            ['Cập nhật', formatDateTime(milestone.updatedAt, { seconds: false })],
          ]} />
          <section>
            <h3 className="font-semibold text-gray-900 mb-2">Cặp đôi đã đạt</h3>
            <MilestoneCouples milestoneId={milestone.milestoneId} />
          </section>
        </div>
      )}
    </Drawer>
  );
};

export default MilestoneCouplesModal;
