import { useCallback, useEffect, useRef, useState } from 'react';
import { History, PackageMinus, PackagePlus, Search, SlidersHorizontal } from 'lucide-react';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import Pagination from '../shared/Pagination';
import SortHeader from '../shared/SortHeader';
import { inventoryApi } from '../../services/storeApi';
import { getCategories } from '../../services/productApi';
import useListParams, { useDebouncedSearch } from '../../hooks/useListParams';

const FILTERS = [
  { key: 'all', label: 'Tất cả', count: 'total' },
  { key: 'low', label: 'Sắp hết (1–5)', count: 'low' },
  { key: 'out', label: 'Hết hàng', count: 'out' },
];

const stockClass = (stock) => (stock === 0 ? 'bg-red-50 text-red-600' : stock <= 5 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700');

/**
 * "Tồn kho" of one store: product code, SKU, name, size, color, stock, shelf. Filters "Sắp hết" / "Hết hàng" and
 * category; row actions open a one-line stock document (receipt, stocktake, disposal for the admin) or the history.
 */
const StockTab = ({ storeId, isAdmin, reloadKey, onNewDocument, onHistory, onStoreLoaded }) => {
  const { params, page, size, setParams, setPage, setSize } = useListParams({ keyword: '', filter: 'all', categoryId: '', sort: '' });
  const applyKeyword = useCallback((keyword) => setParams({ keyword }), [setParams]);
  const [keywordInput, setKeywordInput] = useDebouncedSearch(params.keyword, applyKeyword);
  const [categories, setCategories] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const counter = useRef(0);

  useEffect(() => {
    getCategories().then(setCategories).catch(() => setCategories([]));
  }, []);

  const load = useCallback(async () => {
    const requestId = ++counter.current;
    setLoading(true);
    setError(null);
    try {
      const result = await inventoryApi.getStock({ storeId, ...params, filter: params.filter === 'all' ? undefined : params.filter, page, size });
      if (requestId === counter.current) {
        setData(result);
        onStoreLoaded?.({ storeId: result.storeId, storeName: result.storeName });
      }
    } catch (err) {
      if (requestId === counter.current) setError(err);
    } finally {
      if (requestId === counter.current) setLoading(false);
    }
  }, [storeId, params, page, size, onStoreLoaded]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  const counts = data?.counts;
  const rows = data?.page?.items || [];
  const onSort = (sort) => setParams({ sort });

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col lg:flex-row gap-3 lg:items-center">
        <div className="flex gap-2 overflow-x-auto">
          {FILTERS.map((item) => (
            <button key={item.key} type="button" onClick={() => setParams({ filter: item.key })}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${params.filter === item.key ? 'bg-primary-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}>
              {item.label}{counts ? ` · ${counts[item.count]}` : ''}
            </button>
          ))}
        </div>
        <select value={params.categoryId} onChange={(event) => setParams({ categoryId: event.target.value })} aria-label="Lọc theo danh mục"
          className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="">Mọi danh mục</option>
          {categories.map((category) => <option key={category.categoryId} value={category.categoryId}>{category.categoryName}</option>)}
        </select>
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Mã SP, tên, SKU, mã vạch"
            aria-label="Tìm sản phẩm trong kho" className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !data ? <Loading text="Đang tải tồn kho..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được tồn kho" message={error.message} onRetry={load} /></div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-16">Không có sản phẩm nào khớp bộ lọc.</p>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm min-w-[860px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <SortHeader field="code" label="Mã SP" sort={params.sort} onSort={onSort} />
                  <SortHeader field="sku" label="SKU" sort={params.sort} onSort={onSort} />
                  <SortHeader field="name" label="Tên sản phẩm" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3 font-medium">Size</th>
                  <th className="px-4 py-3 font-medium">Màu</th>
                  <SortHeader field="stock" label="Tồn" sort={params.sort} onSort={onSort} align="right" />
                  <th className="px-4 py-3 font-medium">Vị trí kệ</th>
                  <th className="px-4 py-3 font-medium text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map((row) => (
                  <tr key={row.variantId} className={row.active ? '' : 'opacity-60'}>
                    <td className="px-4 py-3 font-mono text-xs">{row.productCode}</td>
                    <td className="px-4 py-3 font-mono text-xs">{row.sku}{row.barcode && <p className="text-gray-400">{row.barcode}</p>}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900">{row.productName}</p>
                      {!row.active && <p className="text-[11px] text-gray-500">Ngừng kinh doanh</p>}
                    </td>
                    <td className="px-4 py-3">{row.size}</td>
                    <td className="px-4 py-3">{row.color}</td>
                    <td className="px-4 py-3 text-right"><span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${stockClass(row.stock)}`}>{row.stock}</span></td>
                    <td className="px-4 py-3 text-gray-600">{row.shelfLocation || '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button type="button" disabled={!row.active} onClick={() => onNewDocument('import', [row])} title={row.active ? 'Nhập kho' : 'Ngừng kinh doanh: không nhập được'}
                          aria-label={`Nhập kho ${row.sku}`} className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50 disabled:opacity-30"><PackagePlus className="w-4 h-4" /></button>
                        <button type="button" disabled={!row.active} onClick={() => onNewDocument('adjust', [row])} title="Điều chỉnh kiểm kê"
                          aria-label={`Điều chỉnh ${row.sku}`} className="p-2 rounded-lg text-amber-600 hover:bg-amber-50 disabled:opacity-30"><SlidersHorizontal className="w-4 h-4" /></button>
                        {isAdmin && (
                          <button type="button" disabled={row.stock === 0} onClick={() => onNewDocument('dispose', [row])} title="Xuất huỷ"
                            aria-label={`Xuất huỷ ${row.sku}`} className="p-2 rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-30"><PackageMinus className="w-4 h-4" /></button>
                        )}
                        <button type="button" onClick={() => onHistory(row)} title="Lịch sử" aria-label={`Lịch sử ${row.sku}`}
                          className="p-2 rounded-lg text-gray-500 hover:bg-gray-100"><History className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data?.page && !error && (
          <Pagination page={data.page.page} size={data.page.size} totalItems={data.page.totalItems} totalPages={data.page.totalPages}
            onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>
    </div>
  );
};

export default StockTab;
