import { useCallback, useEffect, useRef, useState } from 'react';
import { History, Loader2, PackagePlus, Search, SlidersHorizontal } from 'lucide-react';
import Modal from '../ui/Modal';
import Notice from '../admin/Notice';
import AdminPagination from '../admin/AdminPagination';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import MoneyText from '../shared/MoneyText';
import { inventoryApi } from '../../services/storeApi';
import { formatDateTime } from '../../utils/formatDate';

const PAGE_SIZE = 20;
const FILTERS = [
  { key: 'all', label: 'Tất cả', count: 'total' },
  { key: 'low', label: 'Sắp hết (1–5)', count: 'low' },
  { key: 'out', label: 'Hết hàng', count: 'out' },
];

const stockClass = (stock) => (stock === 0 ? 'bg-red-50 text-red-600' : stock <= 5 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700');

/** Movements of one SKU in the store, newest first. */
const MovementsModal = ({ row, storeId, onClose }) => {
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!row) return undefined;
    let cancelled = false;
    setError(null);
    inventoryApi.getMovements(row.variantId, { storeId, page, size: 10 })
      .then((data) => { if (!cancelled) setResult(data); })
      .catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [row, storeId, page]);

  return (
    <Modal open={Boolean(row)} size="lg" onClose={onClose} title={row ? `Lịch sử kho · ${row.sku}` : ''}
      footer={<button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Đóng</button>}>
      {error ? <ErrorState title="Không tải được lịch sử" message={error.message} /> : !result ? <Loading text="Đang tải lịch sử..." /> : result.items.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-500">Chưa có biến động nào.</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[560px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Thời gian</th>
                  <th className="px-3 py-2 font-medium">Loại</th>
                  <th className="px-3 py-2 font-medium text-right">Thay đổi</th>
                  <th className="px-3 py-2 font-medium text-right">Còn lại</th>
                  <th className="px-3 py-2 font-medium">Lý do / người làm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {result.items.map((movement) => (
                  <tr key={movement.movementId}>
                    <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-500">{formatDateTime(movement.createdAt)}</td>
                    <td className="px-3 py-2">{movement.typeLabel}{movement.invoiceCode && <p className="text-xs font-mono text-gray-500">{movement.invoiceCode}</p>}</td>
                    <td className={`px-3 py-2 text-right font-semibold ${movement.changeQty > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                      {movement.changeQty > 0 ? '+' : ''}{movement.changeQty}
                    </td>
                    <td className="px-3 py-2 text-right">{movement.qtyAfter}</td>
                    <td className="px-3 py-2 text-xs text-gray-600">{movement.reason || '—'}<p className="text-gray-400">{movement.createdByName}</p></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <AdminPagination page={result.page} pageSize={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
            onPageChange={setPage} itemLabel="biến động" />
        </>
      )}
    </Modal>
  );
};

/**
 * Stock of one store: counts, filters "Sắp hết" / "Hết hàng", import (quantity > 0), adjust to the counted quantity
 * (reason required) and the history of each SKU. Prices and products are read only here.
 * stores: admin only — the store to work on is chosen; staff always see their own store.
 */
const InventoryBoard = ({ stores = null }) => {
  const [storeId, setStoreId] = useState('');
  const [filter, setFilter] = useState('all');
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [action, setAction] = useState(null); // { type: 'import' | 'adjust', row }
  const [form, setForm] = useState({ quantity: '', reason: '', shelfLocation: '' });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [historyRow, setHistoryRow] = useState(null);
  const requestCounter = useRef(0);

  useEffect(() => {
    if (keywordInput.trim() === keyword) return undefined;
    const timer = setTimeout(() => { setKeyword(keywordInput.trim()); setPage(0); }, 350);
    return () => clearTimeout(timer);
  }, [keywordInput, keyword]);

  const load = useCallback(async ({ silent = false } = {}) => {
    const requestId = ++requestCounter.current;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const result = await inventoryApi.getStock({ storeId: storeId || undefined, keyword, filter, page, size: PAGE_SIZE });
      if (requestId === requestCounter.current) setData(result);
    } catch (err) {
      if (requestId === requestCounter.current) setError(err);
    } finally {
      if (requestId === requestCounter.current) setLoading(false);
    }
  }, [storeId, keyword, filter, page]);

  useEffect(() => {
    load();
  }, [load]);

  const open = (type, row) => {
    setAction({ type, row });
    setForm({ quantity: type === 'adjust' ? String(row.stock) : '', reason: '', shelfLocation: row.shelfLocation || '' });
    setFormError('');
  };

  const submit = async () => {
    const quantity = Number(form.quantity);
    if (!Number.isInteger(quantity) || (action.type === 'import' ? quantity < 1 : quantity < 0)) {
      setFormError(action.type === 'import' ? 'Số lượng nhập phải là số nguyên lớn hơn 0' : 'Số lượng thực tế phải là số nguyên không âm');
      return;
    }
    if (action.type === 'adjust' && !form.reason.trim()) {
      setFormError('Vui lòng nhập lý do điều chỉnh');
      return;
    }
    setSaving(true);
    try {
      const target = storeId ? Number(storeId) : undefined;
      if (action.type === 'import') {
        await inventoryApi.importStock({ storeId: target, variantId: action.row.variantId, quantity, reason: form.reason.trim() || null,
          shelfLocation: form.shelfLocation.trim() !== (action.row.shelfLocation || '') ? form.shelfLocation.trim() : null });
      } else {
        await inventoryApi.adjust({ storeId: target, variantId: action.row.variantId, actualQuantity: quantity, reason: form.reason.trim() });
      }
      setNotice({ type: 'success', text: `${action.type === 'import' ? 'Đã nhập' : 'Đã điều chỉnh'} ${action.row.sku}` });
      setAction(null);
      load({ silent: true });
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const counts = data?.counts;
  const rows = data?.page?.items || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Kho hàng</h2>
          <p className="text-sm text-gray-500 mt-1">
            Tồn kho tại {data?.storeName ? <strong>{data.storeName}</strong> : 'cửa hàng'}. Mọi lần nhập / điều chỉnh / bán đều được ghi vào sổ kho.
          </p>
        </div>
        {stores && (
          <select value={storeId || data?.storeId || ''} onChange={(event) => { setStoreId(event.target.value); setPage(0); }}
            aria-label="Cửa hàng" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
            {stores.map((store) => <option key={store.storeId} value={store.storeId}>{store.storeName}{store.isWarehouse ? ' (kho tổng)' : ''}</option>)}
          </select>
        )}
      </div>
      <Notice notice={notice} onClose={() => setNotice(null)} />

      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col md:flex-row gap-3 md:items-center">
        <div className="flex gap-2 overflow-x-auto">
          {FILTERS.map((item) => (
            <button key={item.key} type="button" onClick={() => { setFilter(item.key); setPage(0); }}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${filter === item.key ? 'bg-primary-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}>
              {item.label}{counts ? ` · ${counts[item.count]}` : ''}
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Tên sản phẩm, SKU, mã vạch"
            aria-label="Tìm sản phẩm trong kho" className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !data ? <Loading text="Đang tải tồn kho..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được tồn kho" message={error.message} onRetry={() => load()} /></div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-16">Không có sản phẩm nào khớp bộ lọc.</p>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm min-w-[760px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Sản phẩm</th>
                  <th className="px-4 py-3 font-medium">SKU</th>
                  <th className="px-4 py-3 font-medium">Size / màu</th>
                  <th className="px-4 py-3 font-medium text-right">Giá</th>
                  <th className="px-4 py-3 font-medium text-right">Tồn</th>
                  <th className="px-4 py-3 font-medium">Vị trí kệ</th>
                  <th className="px-4 py-3 font-medium text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map((row) => (
                  <tr key={row.variantId} className={row.active ? '' : 'opacity-60'}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900">{row.productName}</p>
                      {!row.active && <p className="text-[11px] text-gray-500">Đang ẩn khỏi cửa hàng</p>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{row.sku}{row.barcode && <p className="text-gray-400">{row.barcode}</p>}</td>
                    <td className="px-4 py-3">{row.size} / {row.color}</td>
                    <td className="px-4 py-3 text-right"><MoneyText value={row.price} /></td>
                    <td className="px-4 py-3 text-right"><span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${stockClass(row.stock)}`}>{row.stock}</span></td>
                    <td className="px-4 py-3 text-gray-600">{row.shelfLocation || '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => open('import', row)} title="Nhập hàng" aria-label={`Nhập hàng ${row.sku}`}
                          className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50"><PackagePlus className="w-4 h-4" /></button>
                        <button type="button" onClick={() => open('adjust', row)} title="Điều chỉnh" aria-label={`Điều chỉnh ${row.sku}`}
                          className="p-2 rounded-lg text-amber-600 hover:bg-amber-50"><SlidersHorizontal className="w-4 h-4" /></button>
                        <button type="button" onClick={() => setHistoryRow(row)} title="Lịch sử" aria-label={`Lịch sử ${row.sku}`}
                          className="p-2 rounded-lg text-gray-500 hover:bg-gray-100"><History className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data?.page && (
          <AdminPagination page={data.page.page} pageSize={data.page.size} totalItems={data.page.totalItems}
            totalPages={data.page.totalPages} onPageChange={setPage} itemLabel="SKU" />
        )}
      </div>

      <Modal open={Boolean(action)} size="sm" onClose={() => setAction(null)} closeDisabled={saving}
        title={action ? `${action.type === 'import' ? 'Nhập hàng' : 'Điều chỉnh tồn kho'} · ${action.row.sku}` : ''}
        footer={(
          <>
            <button type="button" onClick={() => setAction(null)} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Hủy</button>
            <button type="button" onClick={submit} disabled={saving}
              className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu
            </button>
          </>
        )}>
        {action && (
          <div className="space-y-3 text-sm">
            <p className="text-gray-600">{action.row.productName} · {action.row.size} / {action.row.color} · tồn hiện tại <strong>{action.row.stock}</strong></p>
            <div>
              <label htmlFor="stockQuantity" className="block text-gray-700 mb-1">{action.type === 'import' ? 'Số lượng nhập *' : 'Số lượng thực tế *'}</label>
              <input id="stockQuantity" inputMode="numeric" value={form.quantity} autoFocus
                onChange={(event) => { setForm((current) => ({ ...current, quantity: event.target.value.replace(/\D/g, '') })); setFormError(''); }}
                className="input-field py-2" />
              {action.type === 'adjust' && form.quantity !== '' && Number(form.quantity) !== action.row.stock && (
                <p className="text-xs text-gray-500 mt-1">Chênh lệch: {Number(form.quantity) - action.row.stock > 0 ? '+' : ''}{Number(form.quantity) - action.row.stock}</p>
              )}
            </div>
            <div>
              <label htmlFor="stockReason" className="block text-gray-700 mb-1">{action.type === 'import' ? 'Ghi chú' : 'Lý do *'}</label>
              <input id="stockReason" value={form.reason} maxLength={255} placeholder={action.type === 'import' ? 'VD: Nhập từ kho tổng' : 'VD: Kiểm kê cuối ngày'}
                onChange={(event) => { setForm((current) => ({ ...current, reason: event.target.value })); setFormError(''); }} className="input-field py-2" />
            </div>
            {action.type === 'import' && (
              <div>
                <label htmlFor="stockShelf" className="block text-gray-700 mb-1">Vị trí kệ</label>
                <input id="stockShelf" value={form.shelfLocation} maxLength={50}
                  onChange={(event) => setForm((current) => ({ ...current, shelfLocation: event.target.value }))} className="input-field py-2" />
              </div>
            )}
            {formError && <p className="text-xs text-red-600">{formError}</p>}
          </div>
        )}
      </Modal>

      <MovementsModal row={historyRow} storeId={storeId || data?.storeId} onClose={() => setHistoryRow(null)} />
    </div>
  );
};

export default InventoryBoard;
