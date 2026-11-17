import { INVOICE_STATUS, invoiceStatusLabel } from '../../utils/invoiceStatus';
import { formatDateTime } from '../../utils/formatDate';

/** Timeline of an invoice from invoice_histories (oldest first). */
const InvoiceTimeline = ({ histories = [] }) => {
  if (!histories.length) return <p className="text-sm text-gray-500">Chưa có lịch sử.</p>;
  return (
    <ol className="relative border-l border-gray-200 ml-2 space-y-4">
      {histories.map((history) => (
        <li key={history.historyId} className="ml-5">
          <span className={`absolute -left-[7px] mt-1.5 w-3.5 h-3.5 rounded-full ring-4 ring-white ${INVOICE_STATUS[history.statusTo]?.dot || 'bg-gray-400'}`} />
          <p className={`text-sm font-semibold ${history.statusTo === 'cancelled' ? 'text-red-700' : 'text-gray-900'}`}>
            {history.statusFrom ? history.statusToLabel || invoiceStatusLabel(history.statusTo) : 'Tạo đơn hàng'}
          </p>
          <p className="text-xs text-gray-500">{formatDateTime(history.createdAt)}{history.updatedByName ? ` · ${history.updatedByName}` : ''}</p>
          {history.note && <p className="text-sm text-gray-700 mt-0.5">{history.note}</p>}
        </li>
      ))}
    </ol>
  );
};

export default InvoiceTimeline;
