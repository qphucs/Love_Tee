import { CUSTOM_STATUS, NEGATIVE_STATUSES, statusLabel } from '../../utils/customRequestConstants';
import { formatDateTime } from '../../utils/formatDate';

/**
 * Timeline from GET /custom-requests/{id}/histories (oldest first).
 * Revision / rejected / expired / cancelled steps use their own colour.
 */
const CustomStatusTimeline = ({ histories = [] }) => {
  if (!histories.length) {
    return <p className="text-sm text-gray-500">Chưa có lịch sử.</p>;
  }
  return (
    <ol className="relative border-l border-gray-200 ml-2 space-y-5">
      {histories.map((history) => {
        const negative = NEGATIVE_STATUSES.includes(history.statusTo);
        const sameStatus = history.statusFrom === history.statusTo;
        const dot = CUSTOM_STATUS[history.statusTo]?.dot || 'bg-gray-400';
        return (
          <li key={history.historyId} className="ml-5">
            <span className={`absolute -left-[7px] mt-1.5 w-3.5 h-3.5 rounded-full ring-4 ring-white ${dot}`} />
            <div className={`rounded-xl px-3 py-2 ${negative ? 'bg-orange-50 border border-orange-100' : ''}`}>
              <p className={`text-sm font-semibold ${negative ? 'text-orange-700' : 'text-gray-900'}`}>
                {sameStatus ? 'Cập nhật' : history.statusToLabel || statusLabel(history.statusTo)}
              </p>
              <p className="text-xs text-gray-500">
                {formatDateTime(history.createdAt)}
                {' · '}
                {history.changedBy ? history.changedBy.fullName : 'Hệ thống'}
              </p>
              {history.note && <p className="text-sm text-gray-700 mt-1 whitespace-pre-line">{history.note}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
};

export default CustomStatusTimeline;
