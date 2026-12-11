import { useState } from 'react';
import Highlight from '../shared/Highlight';
import ProductThumb from '../pos/ProductThumb';
import { CellStack, DetailFigures, ExpandableRow, ExpandAllButton } from '../ui';
import { formatDate, formatDateTime } from '../../utils/formatDate';

/** Labels of stock_movements.type. */
export const MOVEMENT_TYPES = [
  { value: 'import', label: 'Nhập hàng' },
  { value: 'export', label: 'Xuất hàng' },
  { value: 'adjust', label: 'Kiểm kê (cũ)' },
  { value: 'dispose', label: 'Xuất huỷ' },
  { value: 'discontinue', label: 'Ngừng kinh doanh' },
  { value: 'pos_sale', label: 'Bán tại quầy' },
  { value: 'online_sale', label: 'Xuất đơn online' },
  { value: 'cancel_restore', label: 'Hoàn hàng (hủy / hoàn tiền)' },
  { value: 'pos_return', label: 'Khách trả tại quầy' },
];

const TYPE_BADGES = {
  import: 'bg-emerald-50 text-emerald-700',
  export: 'bg-orange-50 text-orange-700',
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
 * Rows of the stock history (MovementRow of the API): Thời gian | Sản phẩm (showProduct, history of several products) |
 * Thay đổi | Còn lại, each row opens the document, the person, the stock before → after and the reason.
 * onOpenDocument(documentId) makes the document code clickable.
 */
const MovementTable = ({ rows, showProduct = false, onOpenDocument, keyword = '' }) => {
  const [open, setOpen] = useState(() => new Set());
  const toggle = (id) => setOpen((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const allOpen = rows.length > 0 && rows.every((row) => open.has(row.movementId));
  const columns = showProduct ? 5 : 4;

  return (
    <div className="list-fill">
      <div className="flex justify-end px-3 py-2">
        <ExpandAllButton allOpen={allOpen} onClick={() => setOpen(allOpen ? new Set() : new Set(rows.map((row) => row.movementId)))} />
      </div>
      <div className="list-scroll overflow-x-auto [contain:paint]">
        <table className={`w-full table-fixed text-sm ${showProduct ? 'min-w-[640px]' : 'min-w-[420px]'}`}>
          <colgroup>
            <col className={showProduct ? 'w-[20%]' : 'w-[36%]'} />
            {showProduct && <col className="w-[44%]" />}
            <col className={showProduct ? 'w-[18%]' : 'w-[32%]'} />
            <col className={showProduct ? 'w-[12%]' : 'w-[22%]'} />
            <col className="w-12" />
          </colgroup>
          <thead className="bg-gray-50 text-gray-500 text-left">
            <tr>
              <th className="px-3 py-2 font-medium">Thời gian</th>
              {showProduct && <th className="px-3 py-2 font-medium">Sản phẩm</th>}
              <th className="px-3 py-2 font-medium text-right">Thay đổi</th>
              <th className="px-3 py-2 font-medium text-right">Còn lại</th>
              <th className="px-2 py-2"><span className="sr-only">Mở rộng</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {rows.map((row) => {
              const [day, time] = [formatDate(row.createdAt), formatDateTime(row.createdAt).split(' ')[1]];
              const docLink = row.documentCode
                ? (onOpenDocument
                  ? <button key="doc" type="button" onClick={() => onOpenDocument(row.documentId)} className="font-mono text-primary-600 hover:underline"><Highlight text={row.documentCode} keyword={keyword} /></button>
                  : <span key="doc" className="font-mono">{row.documentCode}</span>)
                : null;
              const invoice = row.invoiceCode ? <span key="inv" className="block font-mono text-xs text-warm-500"><Highlight text={row.invoiceCode} keyword={keyword} /></span> : null;
              return (
                <ExpandableRow key={row.movementId} colSpan={columns} expanded={open.has(row.movementId)}
                  onToggle={() => toggle(row.movementId)} label={`biến động ${row.sku || ''} ${day} ${time || ''}`.trim()}
                  detail={(
                    <DetailFigures items={[
                      ['Chứng từ', docLink || invoice ? <span key="docs">{docLink}{invoice}</span> : '—'],
                      ['Người thực hiện', row.createdByName || '—'],
                      ['Tồn trước → sau', `${row.qtyAfter - row.changeQty} → ${row.qtyAfter}`],
                      ['Lý do', row.reason || '—'],
                    ]} />
                  )}>
                  <td className="px-3 py-2.5"><CellStack primary={day} secondary={time} /></td>
                  {showProduct && (
                    <td className="px-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ProductThumb url={row.imageUrl} name={row.productName} className="h-9 w-9 shrink-0" />
                        <CellStack
                          primary={<Highlight text={row.productName} keyword={keyword} />}
                          secondary={<>{[row.color, row.size].filter(Boolean).join(' · ')} · <span className="font-mono"><Highlight text={row.sku} keyword={keyword} /></span></>} />
                      </div>
                    </td>
                  )}
                  <td className="px-3 py-2.5">
                    <CellStack align="right"
                      primary={<span className={`font-semibold ${row.changeQty > 0 ? 'text-emerald-600' : 'text-red-600'}`}>{row.changeQty > 0 ? '+' : '−'}{Math.abs(row.changeQty)}</span>}
                      secondary={row.typeLabel} />
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-medium text-warm-900">{row.qtyAfter}</td>
                </ExpandableRow>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default MovementTable;
