import { useState } from 'react';
import Highlight from '../shared/Highlight';
import ProductThumb from '../pos/ProductThumb';
import { CellStack, DetailFigures, DetailWindow } from '../ui';
import RowActions from '../shared/RowActions';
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
 * Thay đổi | Còn lại. The eye icon opens the window with the document, the person, the stock before → after and the reason.
 * onOpenDocument(documentId) opens the document from that window.
 */
const MovementTable = ({ rows, showProduct = false, onOpenDocument, keyword = '' }) => {
  const [viewingId, setViewingId] = useState(null);
  const viewing = rows.find((row) => row.movementId === viewingId) || null;

  const detailOf = (row) => {
    const docLink = row.documentCode
      ? (onOpenDocument
        ? <button type="button" onClick={() => { setViewingId(null); onOpenDocument(row.documentId); }} className="font-mono text-primary-600 hover:underline">{row.documentCode}</button>
        : <span className="font-mono">{row.documentCode}</span>)
      : null;
    const invoice = row.invoiceCode ? <span className="block font-mono text-xs text-warm-500">{row.invoiceCode}</span> : null;
    return (
      <DetailFigures items={[
        ['Chứng từ', docLink || invoice ? <span key="docs">{docLink}{invoice}</span> : '—'],
        ['Người thực hiện', row.createdByName || '—'],
        ['Tồn trước → sau', `${row.qtyAfter - row.changeQty} → ${row.qtyAfter}`],
        ['Lý do', row.reason || '—'],
      ]} />
    );
  };

  return (
    <>
      <div className="list-fill">
        <div className="list-scroll overflow-x-auto [contain:paint]">
          <table className={`w-full table-fixed text-sm ${showProduct ? 'min-w-[640px]' : 'min-w-[420px]'}`}>
            <colgroup>
              <col className="w-12" />
              <col className={showProduct ? 'w-[18%]' : 'w-[34%]'} />
              {showProduct && <col className="w-[38%]" />}
              <col className={showProduct ? 'w-[16%]' : 'w-[24%]'} />
              <col className={showProduct ? 'w-[12%]' : 'w-[18%]'} />
              <col className="w-28" />
            </colgroup>
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">STT</th>
                <th className="px-3 py-2 font-medium">Thời gian</th>
                {showProduct && <th className="px-3 py-2 font-medium">Sản phẩm</th>}
                <th className="px-3 py-2 font-medium text-right">Thay đổi</th>
                <th className="px-3 py-2 font-medium text-right">Còn lại</th>
                <th className="px-3 py-2 font-medium text-right">Chức năng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map((row, index) => {
                const [day, time] = [formatDate(row.createdAt), formatDateTime(row.createdAt).split(' ')[1]];
                return (
                  <tr key={row.movementId} className="transition-colors hover:bg-warm-50/70">
                    <td className="px-3 py-2.5 text-warm-500 tabular-nums">{index + 1}</td>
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
                    <td className="px-3 py-2.5">
                      <RowActions onDetail={() => setViewingId(row.movementId)} label={`${row.sku || ''} ${day}`.trim()} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <DetailWindow open={Boolean(viewing)} onClose={() => setViewingId(null)}
        title={viewing?.typeLabel || 'Biến động kho'}
        description={viewing ? [viewing.sku, formatDateTime(viewing.createdAt)].filter(Boolean).join(' · ') : undefined}>
        {viewing && detailOf(viewing)}
      </DetailWindow>
    </>
  );
};

export default MovementTable;
