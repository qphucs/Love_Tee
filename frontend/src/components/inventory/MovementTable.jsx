import Highlight from '../shared/Highlight';
import { formatDateTime } from '../../utils/formatDate';

/** Labels of stock_movements.type. */
export const MOVEMENT_TYPES = [
  { value: 'import', label: 'Nhập kho' },
  { value: 'adjust', label: 'Điều chỉnh kiểm kê' },
  { value: 'adjust_down', label: 'Điều chỉnh giảm' },
  { value: 'dispose', label: 'Xuất huỷ' },
  { value: 'discontinue', label: 'Ngừng kinh doanh' },
  { value: 'pos_sale', label: 'Bán tại quầy' },
  { value: 'online_sale', label: 'Xuất đơn online' },
  { value: 'cancel_restore', label: 'Hoàn kho do hủy đơn' },
];

const TYPE_BADGES = {
  import: 'bg-emerald-50 text-emerald-700',
  adjust: 'bg-amber-50 text-amber-700',
  dispose: 'bg-red-50 text-red-700',
  discontinue: 'bg-gray-200 text-gray-700',
  pos_sale: 'bg-blue-50 text-blue-700',
  online_sale: 'bg-indigo-50 text-indigo-700',
  cancel_restore: 'bg-teal-50 text-teal-700',
};

export const MovementTypeBadge = ({ type, label }) => (
  <span className={`px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${TYPE_BADGES[type] || 'bg-gray-100 text-gray-600'}`}>{label}</span>
);

/**
 * Rows of the stock history (MovementRow of the API). showStore / showProduct add the store and SKU columns
 * (history over several stores or products). onOpenDocument(documentId) makes the document code clickable.
 */
const MovementTable = ({ rows, showStore = false, showProduct = false, onOpenDocument, keyword = '' }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-sm min-w-[640px]">
      <thead className="bg-gray-50 text-gray-500 text-left">
        <tr>
          <th className="px-3 py-2 font-medium">Thời gian</th>
          {showStore && <th className="px-3 py-2 font-medium">Cửa hàng / kho</th>}
          {showProduct && <th className="px-3 py-2 font-medium">SKU</th>}
          <th className="px-3 py-2 font-medium">Loại</th>
          <th className="px-3 py-2 font-medium text-right">Thay đổi</th>
          <th className="px-3 py-2 font-medium text-right">Còn lại</th>
          <th className="px-3 py-2 font-medium">Chứng từ</th>
          <th className="px-3 py-2 font-medium">Lý do / người thực hiện</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-50">
        {rows.map((row) => (
          <tr key={row.movementId}>
            <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-500">{formatDateTime(row.createdAt)}</td>
            {showStore && <td className="px-3 py-2 whitespace-nowrap">{row.storeName}<p className="text-xs text-gray-400 font-mono">{row.storeCode}</p></td>}
            {showProduct && (
              <td className="px-3 py-2">
                <p className="font-mono text-xs"><Highlight text={row.sku} keyword={keyword} /></p>
                <p className="text-xs text-gray-500 max-w-[200px] truncate"><Highlight text={row.productName} keyword={keyword} /> · {row.size}/{row.color}</p>
              </td>
            )}
            <td className="px-3 py-2"><MovementTypeBadge type={row.type} label={row.typeLabel} /></td>
            <td className={`px-3 py-2 text-right font-semibold ${row.changeQty > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
              {row.changeQty > 0 ? '+' : ''}{row.changeQty}
            </td>
            <td className="px-3 py-2 text-right">{row.qtyAfter}</td>
            <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">
              {row.documentCode && (onOpenDocument
                ? <button type="button" onClick={() => onOpenDocument(row.documentId)} className="text-primary-600 hover:underline"><Highlight text={row.documentCode} keyword={keyword} /></button>
                : row.documentCode)}
              {row.invoiceCode && <span className="block text-gray-500"><Highlight text={row.invoiceCode} keyword={keyword} /></span>}
              {!row.documentCode && !row.invoiceCode && '—'}
            </td>
            <td className="px-3 py-2 text-xs text-gray-600 max-w-[260px]">
              <p className="break-words">{row.reason || '—'}</p>
              <p className="text-gray-400">{row.createdByName}</p>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export default MovementTable;
