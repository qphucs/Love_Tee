import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CellStack, DetailFigures, DetailWindow } from '../../../components/ui';
import RowActions from '../../../components/shared/RowActions';
import usePaged from '../../../hooks/usePaged';
import useLocalSearch from '../../../hooks/useLocalSearch';
import { inventoryApi } from '../../../services/storeApi';
import { adminProductApi } from '../../../services/adminApi';
import Loading from '../../../components/shared/Loading';
import ErrorState from '../../../components/shared/ErrorState';
import NoResults from '../../../components/shared/NoResults';
import Pagination from '../../../components/shared/Pagination';
import MoneyText from '../../../components/shared/MoneyText';
import SearchBox from '../../../components/shared/SearchBox';
import DateRangeFilter from '../../../components/shared/DateRangeFilter';
import MovementTable from '../../../components/inventory/MovementTable';
import { StatusBadge as InvoiceStatusBadge } from '../../../components/invoices/InvoiceDrawer';
import { CHANNEL_LABELS } from '../../../components/invoices/invoiceLabels';
import { dateRangeParams } from '../../../utils/dateRange';
import { formatDate, formatDateTime } from '../../../utils/formatDate';

const keyOf = (row) => `${row.invoiceId}-${row.sku}-${row.createdAt}`;

/** Lines of the product's invoices, one table; the eye icon opens the line's details in a window. */
const SalesTable = ({ result, setPage, setSize }) => {
  const [viewingKey, setViewingKey] = useState(null);
  const viewing = result.items.find((row) => keyOf(row) === viewingKey) || null;
  return (
    <>
      <div className="border border-gray-100 rounded-xl overflow-hidden">
        <div className="overflow-x-auto [contain:paint]">
          <table className="w-full table-fixed text-sm min-w-[520px]">
            <colgroup><col className="w-12" /><col className="w-[22%]" /><col className="w-[32%]" /><col className="w-[10%]" /><col className="w-[18%]" /><col className="w-28" /></colgroup>
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">STT</th>
                <th className="px-3 py-2 font-medium">Thời gian</th>
                <th className="px-3 py-2 font-medium">Hoá đơn</th>
                <th className="px-3 py-2 font-medium text-right">SL</th>
                <th className="px-3 py-2 font-medium text-right">Thành tiền</th>
                <th className="px-3 py-2 font-medium text-right">Chức năng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {result.items.map((row, index) => {
                const key = keyOf(row);
                return (
                  <tr key={key} className="transition-colors hover:bg-warm-50/70">
                    <td className="px-3 py-2.5 text-warm-500 tabular-nums">{(result.page ?? 0) * (result.size ?? 10) + index + 1}</td>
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
                    <td className="px-3 py-2.5">
                      <RowActions onDetail={() => setViewingKey(key)} label={`${row.invoiceCode} ${row.sku}`} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
          onPageChange={setPage} onSizeChange={setSize} />
      </div>
      <DetailWindow open={Boolean(viewing)} onClose={() => setViewingKey(null)}
        title={viewing ? `Hoá đơn ${viewing.invoiceCode}` : ''} description={viewing?.sku}>
        {viewing && (
          <DetailFigures items={[
            ['SKU', <span key="sku" className="font-mono">{viewing.sku}</span>],
            ['Phân loại', viewing.option || '—'],
            ['Đơn giá', <MoneyText key="price" value={viewing.unitPrice} />],
            ['Trạng thái', <InvoiceStatusBadge key="status" status={viewing.invoiceStatus} />],
          ]} />
        )}
      </DetailWindow>
    </>
  );
};

/**
 * "Lịch sử bán gần đây": invoice lines of the product (prices are the snapshot of each invoice).
 * Filters: invoice code / SKU / buyer (search) and the day of the invoice (date range).
 */
export const ProductSalesSection = ({ productId }) => {
  const search = useLocalSearch();
  const [range, setRange] = useState({ from: '', to: '' });
  const { result, error, setPage, setSize } = usePaged(
    (page, size) => adminProductApi.getSales(productId, {
      page, size, keyword: search.keyword || undefined, ...dateRangeParams(range.from, range.to),
    }),
    JSON.stringify([productId, search.keyword, range.from, range.to]),
  );
  const filtered = Boolean(search.keyword || range.from || range.to);

  let body;
  if (error) body = <ErrorState title="Không tải được lịch sử bán" message={error.message} />;
  else if (!result) body = <Loading text="Đang tải lịch sử bán..." />;
  else if (!result.items.length) {
    body = filtered
      ? <NoResults keyword={search.keyword} emptyText="Không có lần bán nào khớp bộ lọc" onClear={search.search.onClear} />
      : <p className="text-sm text-gray-500 text-center py-8">Sản phẩm chưa được bán.</p>;
  } else body = <SalesTable result={result} setPage={setPage} setSize={setSize} />;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3">
        <SearchBox {...search.search} className="flex-1" placeholder="Mã hoá đơn, SKU, tên người mua…" ariaLabel="Tìm lịch sử bán" />
        <DateRangeFilter from={range.from} to={range.to} onChange={setRange} label="Ngày bán" />
      </div>
      <div className={result && !error && search.search.pending ? 'opacity-60' : ''}>{body}</div>
    </div>
  );
};

/** "Lịch sử xuất nhập" of the product: every movement of its SKUs. Filters: SKU, code / product (search), date range. */
export const ProductStockHistorySection = ({ productId, variants, variantId, onVariantChange }) => {
  const search = useLocalSearch();
  const [range, setRange] = useState({ from: '', to: '' });
  const { result, error, setPage, setSize } = usePaged(
    (page, size) => inventoryApi.searchMovements({
      productId,
      variantId: variantId || undefined,
      keyword: search.keyword || undefined,
      ...dateRangeParams(range.from, range.to),
      page,
      size,
    }),
    JSON.stringify([productId, variantId || '', search.keyword, range.from, range.to]),
  );
  const filtered = Boolean(search.keyword || range.from || range.to || variantId);

  let body;
  if (error) body = <ErrorState title="Không tải được lịch sử xuất nhập" message={error.message} />;
  else if (!result) body = <Loading text="Đang tải lịch sử xuất nhập..." />;
  else if (!result.items.length) {
    body = filtered
      ? <NoResults keyword={search.keyword} emptyText="Không có biến động nào khớp bộ lọc" onClear={search.search.onClear} />
      : <p className="text-sm text-gray-500 text-center py-8">Chưa có biến động xuất nhập nào.</p>;
  } else {
    body = (
      <div className="border border-gray-100 rounded-xl overflow-hidden">
        <MovementTable rows={result.items} showProduct={!variantId} />
        <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
          onPageChange={setPage} onSizeChange={setSize} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3">
        <select value={variantId || ''} onChange={(event) => onVariantChange(event.target.value)} aria-label="Lọc theo SKU"
          className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm">
          <option value="">Tất cả SKU</option>
          {variants.map((variant) => <option key={variant.variantId} value={variant.variantId}>{variant.sku}</option>)}
        </select>
        <SearchBox {...search.search} className="flex-1" placeholder="Mã SKU, tên sản phẩm, mã phiếu, mã hoá đơn…" ariaLabel="Tìm lịch sử xuất nhập sản phẩm" />
        <DateRangeFilter from={range.from} to={range.to} onChange={setRange} label="Ngày giao dịch" />
      </div>
      <div className={result && !error && search.search.pending ? 'opacity-60' : ''}>{body}</div>
    </div>
  );
};
