import { useEffect, useState } from 'react';
import Modal from '../../../components/ui/Modal';
import Loading from '../../../components/shared/Loading';
import ErrorState from '../../../components/shared/ErrorState';
import { adminMilestoneApi } from '../../../services/adminApi';
import { formatDateTime } from '../../../utils/formatDate';
import { COUPLE_STATUS, REWARD_STATUS } from './coupleStatus';

/** Eye icon of a milestone: couples that reached it and whether they claimed it (GET /admin/milestones/{id}/couples). */
const MilestoneCouplesModal = ({ milestone, onClose }) => {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!milestone) return undefined;
    let cancelled = false;
    setRows(null);
    setError(null);
    adminMilestoneApi.couples(milestone.milestoneId)
      .then((items) => { if (!cancelled) setRows(items); })
      .catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [milestone, reloadKey]);

  return (
    <Modal open={Boolean(milestone)} size="lg" onClose={onClose}
      title={milestone ? `${milestone.milestoneName} (${milestone.requiredDays} ngày): ${milestone.achievedCount} đã đạt, ${milestone.claimedCount} đã nhận` : ''}
      footer={<button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Đóng</button>}>
      {error ? (
        <ErrorState title="Không tải được danh sách" message={error.message} onRetry={() => setReloadKey((key) => key + 1)} />
      ) : !rows ? (
        <Loading text="Đang tải cặp đôi..." />
      ) : rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-gray-500">Chưa có cặp đôi nào đạt cột mốc này.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">Cặp đôi</th>
                <th className="px-3 py-2 font-medium">Đạt lúc</th>
                <th className="px-3 py-2 font-medium">Phần thưởng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map((row) => {
                const couple = COUPLE_STATUS[row.coupleStatus];
                return (
                  <tr key={row.rewardId}>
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
      )}
    </Modal>
  );
};

export default MilestoneCouplesModal;
