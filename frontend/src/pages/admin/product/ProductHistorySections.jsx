import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CellStack, DetailFigures, ExpandableRow, ExpandAllButton } from '../../../components/ui';
import usePaged from '../../../hooks/usePaged';
import { inventoryApi } from '../../../services/storeApi';
import { adminProductApi } from '../../../services/adminApi';
import Loading from '../../../components/shared/Loading';
import ErrorState from '../../../components/shared/ErrorState';
import Pagination from '../../../components/shared/Pagination';
import MoneyText from '../../../components/shared/MoneyText';
import MovementTable from '../../../components/inventory/MovementTable';
import { StatusBadge as InvoiceStatusBadge } from '../../../components/invoices/InvoiceDrawer';
import { CHANNEL_LABELS } from '../../../components/invoices/invoiceLabels';
import { formatDate, formatDateTime } from '../../../utils/formatDate';

/** "Lịch sử bán gần đây": invoice lines of the product (prices are the snapshot of each invoice). */
export const ProductSalesSection = ({ productId }) => {
  const { result, error, setPage, setSize } = usePaged((page, size) => adminProductApi.getSales(productId, { page, size }), String(productId));
  const [open, setOpen] = useState(() => new Set());
  if (error) return <ErrorState title="Không tải được lịch sử bán" message={error.message} />;
  if (!result) return <Loading text="Đang tải lịch sử bán..." />;
  if (!result.items.length) return <p className="text-sm text-gray-500 text-center py-8">Sản phẩm chưa được bán.</p>;
  const keyOf = (row) => `${row.invoiceId}-${row.sku}-${row.createdAt}`;
  const toggle = (key) => setOpen((current) => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  const allOpen = result.items.every((row) => open.has(keyOf(row)));
  return (
    <div className="border border-gray-100 rounded-xl overflow-hidden">
      <div className="flex justify-end px-3 py-2">
        <ExpandAllButton allOpen={allOpen} onClick={() => setOpen(allOpen ? new Set() : new Set(result.items.map(keyOf)))} />
      </div>
      <div className="overflow-x-auto [contain:paint]">
        <table className="w-full table-fixed text-sm min-w-[520px]">
          <colgroup><col className="w-[24%]" /><col className="w-[36%]" /><col className="w-[12%]" /><col className="w-[22%]" /><col className="w-12" /></colgroup>
          <thead className="bg-gray-50 text-gray-500 text-left">
            <tr>
              <th className="px-3 py-2 font-medium">Thời gian</th>
              <th className="px-3 py-2 font-medium">Hoá đơn</th>
              <th className="px-3 py-2 font-medium text-right">SL</th>
              <th className="px-3 py-2 font-medium text-right">Thành tiền</th>
              <th className="px-2 py-2"><span className="sr-only">Mở rộng</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {result.items.map((row) => {
              const key = keyOf(row);
              return (
                <ExpandableRow key={key} colSpan={5} expanded={open.has(key)} onToggle={() => toggle(key)} label={`dòng ${row.invoiceCode} ${row.sku}`}
                  detail={(
                    <DetailFigures items={[
                      ['SKU', <span key="sku" className="font-mono">{row.sku}</span>],
                      ['Phân loại', row.option || '—'],
                      ['Đơn giá', <MoneyText key="price" value={row.unitPrice} />],
                      ['Trạng thái', <InvoiceStatusBadge key="status" status={row.invoiceStatus} />],
                    ]} />
                  )}>
                  <td className="px-3 py-2.5">
                    <CellStack primary={formatDate(row.createdAt)} secondary={formatDateTime(row.createdAt, { seconds: false }).split(' ')[1]} />
                  </td>
                  <td className="px-3 py-2.5">
                    <CellStack
                      primary={<Link to={`/admin/invoices?keyword=${encodeURIComponent(row.invoiceCode)}`} className="font-mono text-primary-600 hover:underline">{row.invoiceCode}</Link>}
                      secondary={`${CHANNEL_LABELS[row.channel] || row.channel}${row.buyerName ? ` · ${row.buyerName}` : ''}`} />
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{row.quantity}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-medium"><MoneyText value={row.lineTotal} /></td>
                </ExpandableRow>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
        onPageChange={setPage} onSizeChange={setSize} />
    </div>
  );
};

/** "Lịch sử xuất nhập" of the product: every movement of its SKUs, filter by SKU. */
export const ProductStockHistorySection = ({ productId, variants, variantId, onVariantChange }) => {
  const { result, error, setPage, setSize } = usePaged(
    (page, size) => inventoryApi.searchMovements({ productId, variantId: variantId || undefined, page, size }),
    `${productId}|${variantId || ''}`,
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select value={variantId || ''} onChange={(event) => onVariantChange(event.target.value)} aria-label="Lọc theo SKU"
          className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm">
          <option value="">Tất cả SKU</option>
          {variants.map((variant) => <option key={variant.variantId} value={variant.variantId}>{variant.sku}</option>)}
        </select>
      </div>
      {error ? <ErrorState title="Không tải được lịch sử xuất nhập" message={error.message} /> : !result ? <Loading text="Đang tải lịch sử xuất nhập..." />
        : !result.items.length ? <p className="text-sm text-gray-500 text-center py-8">Chưa có biến động xuất nhập nào.</p> : (
          <div className="border border-gray-100 rounded-xl overflow-hidden">
            <MovementTable rows={result.items} showProduct={!variantId} />
            <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
              onPageChange={setPage} onSizeChange={setSize} />
          </div>
        )}
    </div>
  );
};
