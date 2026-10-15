import { useEffect, useState } from 'react';
import { History, PackageMinus, PackagePlus, PackageSearch, SlidersHorizontal } from 'lucide-react';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import Pagination from '../shared/Pagination';
import SortHeader from '../shared/SortHeader';
import { inventoryApi } from '../../services/storeApi';
import { getCategories } from '../../services/productApi';
import useListQuery from '../../hooks/useListQuery';
import SearchBox from '../shared/SearchBox';
import Highlight from '../shared/Highlight';
import NoResults from '../shared/NoResults';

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
  const stockList = useListQuery({
    defaults: { filter: 'all', categoryId: '', sort: '' },
    deps: [storeId, reloadKey],
    fetcher: (query, options) => inventoryApi.getStock({ ...query, storeId, filter: query.filter === 'all' ? undefined : query.filter }, options),
  });
  const { params, setParams, setPage, setSize, result: data, loading, error, keyword, reload: load } = stockList;
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    getCategories().then(setCategories).catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    if (data) onStoreLoaded?.({ storeId: data.store?.storeId, storeName: data.store?.storeName });
  }, [data, onStoreLoaded]);

  const counts = data?.counts;
  const rows = data?.items || [];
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
        <SearchBox {...stockList.search} className="flex-1" placeholder="Tìm theo mã SP, SKU, tên, mã vạch…" ariaLabel="Tìm sản phẩm trong kho" />
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !data ? <Loading text="Đang tải tồn kho..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được tồn kho" message={error.message} onRetry={load} /></div>
        ) : rows.length === 0 ? (
          <NoResults keyword={keyword} emptyText="Không có sản phẩm nào khớp bộ lọc" icon={PackageSearch} onClear={stockList.search.onClear} />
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
                    <td className="px-4 py-3 font-mono text-xs"><Highlight text={row.productCode} keyword={keyword} /></td>
                    <td className="px-4 py-3 font-mono text-xs"><Highlight text={row.sku} keyword={keyword} />{row.barcode && <p className="text-gray-400"><Highlight text={row.barcode} keyword={keyword} /></p>}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900"><Highlight text={row.productName} keyword={keyword} /></p>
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
        {data && !error && (
          <Pagination page={data.page} size={data.size} totalItems={data.totalItems} totalPages={data.totalPages}
            onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>
    </div>
  );
};

export default StockTab;
