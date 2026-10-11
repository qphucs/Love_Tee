import { useState } from 'react';
import { Link } from 'react-router-dom';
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
import { formatDateTime } from '../../../utils/formatDate';

/** "Lịch sử bán gần đây": invoice lines of the product (prices are the snapshot of each invoice). */
export const ProductSalesSection = ({ productId }) => {
  const { result, error, setPage, setSize } = usePaged((page, size) => adminProductApi.getSales(productId, { page, size }), String(productId));
  if (error) return <ErrorState title="Không tải được lịch sử bán" message={error.message} />;
  if (!result) return <Loading text="Đang tải lịch sử bán..." />;
  if (!result.items.length) return <p className="text-sm text-gray-500 text-center py-8">Sản phẩm chưa được bán.</p>;
  return (
    <div className="border border-gray-100 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[720px]">
          <thead className="bg-gray-50 text-gray-500 text-left">
            <tr>
              <th className="px-3 py-2 font-medium">Thời gian</th>
              <th className="px-3 py-2 font-medium">Hoá đơn</th>
              <th className="px-3 py-2 font-medium">SKU / phân loại</th>
              <th className="px-3 py-2 font-medium text-right">SL</th>
              <th className="px-3 py-2 font-medium text-right">Đơn giá</th>
              <th className="px-3 py-2 font-medium text-right">Thành tiền</th>
              <th className="px-3 py-2 font-medium">Trạng thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {result.items.map((row) => (
              <tr key={`${row.invoiceId}-${row.sku}-${row.createdAt}`}>
                <td className="px-3 py-2 text-xs text-gray-500 whitespace-nowrap">{formatDateTime(row.createdAt, { seconds: false })}</td>
                <td className="px-3 py-2">
                  <Link to={`/admin/invoices?keyword=${encodeURIComponent(row.invoiceCode)}`} className="font-mono text-xs text-primary-600 hover:underline">{row.invoiceCode}</Link>
                  <p className="text-xs text-gray-500">{CHANNEL_LABELS[row.channel] || row.channel}{row.storeName ? ` · ${row.storeName}` : ''}{row.buyerName ? ` · ${row.buyerName}` : ''}</p>
                </td>
                <td className="px-3 py-2"><p className="font-mono text-xs">{row.sku}</p><p className="text-xs text-gray-500">{row.option}</p></td>
                <td className="px-3 py-2 text-right">{row.quantity}</td>
                <td className="px-3 py-2 text-right"><MoneyText value={row.unitPrice} /></td>
                <td className="px-3 py-2 text-right font-medium"><MoneyText value={row.lineTotal} /></td>
                <td className="px-3 py-2"><InvoiceStatusBadge status={row.invoiceStatus} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
        onPageChange={setPage} onSizeChange={setSize} />
    </div>
  );
};

/** "Lịch sử kho" of the product: every movement of its SKUs in every store, filter by SKU and store. */
export const ProductStockHistorySection = ({ productId, variants, stores, variantId, onVariantChange }) => {
  const [storeId, setStoreId] = useState('');
  const { result, error, setPage, setSize } = usePaged(
    (page, size) => inventoryApi.searchMovements({ productId, variantId: variantId || undefined, storeId: storeId || undefined, page, size }),
    `${productId}|${variantId || ''}|${storeId}`,
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select value={variantId || ''} onChange={(event) => onVariantChange(event.target.value)} aria-label="Lọc theo SKU"
          className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm">
          <option value="">Mọi SKU</option>
          {variants.map((variant) => <option key={variant.variantId} value={variant.variantId}>{variant.sku}</option>)}
        </select>
        <select value={storeId} onChange={(event) => setStoreId(event.target.value)} aria-label="Lọc theo cửa hàng"
          className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm">
          <option value="">Mọi cửa hàng / kho</option>
          {stores.map((store) => <option key={store.storeId} value={store.storeId}>{store.storeName}</option>)}
        </select>
      </div>
      {error ? <ErrorState title="Không tải được lịch sử kho" message={error.message} /> : !result ? <Loading text="Đang tải lịch sử kho..." />
        : !result.items.length ? <p className="text-sm text-gray-500 text-center py-8">Chưa có biến động kho nào.</p> : (
          <div className="border border-gray-100 rounded-xl overflow-hidden">
            <MovementTable rows={result.items} showStore showProduct={!variantId} />
            <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
              onPageChange={setPage} onSizeChange={setSize} />
          </div>
        )}
    </div>
  );
};
