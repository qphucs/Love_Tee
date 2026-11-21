import { useEffect, useState } from 'react';
import { ArrowLeft, History, Info, PackageMinus, PackagePlus, PackageSearch, X } from 'lucide-react';
import { DetailGrid } from '../admin/Drawer';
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
import { toCategoryTree, categoryOptionLabel } from '../../utils/categoryTree';

const FILTERS = [
  { key: 'all', label: 'Tất cả', count: 'total' },
  { key: 'low', label: 'Sắp hết (1–5)', count: 'low' },
  { key: 'out', label: 'Hết hàng', count: 'out' },
];

const AVAILABLE_HELP = 'Có thể bán = Số tồn − Đang giữ: số khách còn đặt online được.';

const stockClass = (stock) => (stock === 0 ? 'bg-red-50 text-red-600' : stock <= 5 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700');

/** Column title with an (i) and its explanation as tooltip. */
const HelpHeader = ({ label, help }) => (
  <th className="px-4 py-3 font-medium text-right" title={help}>
    <span className="inline-flex items-center gap-1 cursor-help">{label}<Info className="w-3.5 h-3.5" aria-hidden="true" /></span>
    <span className="sr-only">: {help}</span>
  </th>
);

/**
 * "Số tồn" of the one shop: product code, SKU, name, size, color, stock on hand, held for pending online orders,
 * what can still be sold, shelf. Filters "Sắp hết" / "Hết hàng" (on hand) and category; row actions open a one-line
 * stock document (receipt, disposal for the admin) or the history.
 */
const StockTab = ({ isAdmin, reloadKey, onNewDocument, onHistory }) => {
  const stockList = useListQuery({
    defaults: { filter: 'all', categoryId: '', sort: '' },
    deps: [reloadKey],
    fetcher: (query, options) => inventoryApi.getStock({ ...query, filter: query.filter === 'all' ? undefined : query.filter }, options),
  });
  const { params, setParams, setPage, setSize, result: data, loading, error, keyword, reload: load } = stockList;
  const [categories, setCategories] = useState([]);
  const [selected, setSelected] = useState(null); // the SKU whose detail replaces the list

  useEffect(() => {
    getCategories().then(setCategories).catch(() => setCategories([]));
  }, []);

  const counts = data?.counts;
  const rows = data?.items || [];
  // the row as the last list answered (after a receipt the stock changed), else the one that was opened
  const current = selected ? rows.find((row) => row.variantId === selected.variantId) || selected : null;

  // Escape goes back to the list (unless a form or a confirmation is open)
  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"], [role="alertdialog"]')) setSelected(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selected]);
  const onSort = (sort) => setParams({ sort });

  return (
    <div className="space-y-4">
      {!current && (
      <>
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
          <option value="">Tất cả danh mục</option>
          {toCategoryTree(categories).map((category) => <option key={category.categoryId} value={category.categoryId}>{categoryOptionLabel(category)}</option>)}
        </select>
        <SearchBox {...stockList.search} className="flex-1" placeholder="Tìm theo tên, ID, SKU…" ariaLabel="Tìm sản phẩm" />
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !data ? <Loading text="Đang tải số tồn..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được số tồn" message={error.message} onRetry={load} /></div>
        ) : rows.length === 0 ? (
          <NoResults keyword={keyword} emptyText="Không có sản phẩm nào khớp bộ lọc" icon={PackageSearch} onClear={stockList.search.onClear} />
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm min-w-[760px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <SortHeader field="code" label="ID sản phẩm" sort={params.sort} onSort={onSort} />
                  <SortHeader field="name" label="Tên sản phẩm" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3 font-medium">Size</th>
                  <th className="px-4 py-3 font-medium">Màu</th>
                  <SortHeader field="stock" label="Số tồn" sort={params.sort} onSort={onSort} align="right" />
                  <HelpHeader label="Có thể bán" help={AVAILABLE_HELP} />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map((row) => (
                  <tr key={row.variantId} onClick={() => setSelected(row)} className={`cursor-pointer hover:bg-gray-50 ${row.active ? '' : 'opacity-60'}`}>
                    <td className="px-4 py-3 font-mono text-xs"><Highlight text={row.productCode} keyword={keyword} /></td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900"><Highlight text={row.productName} keyword={keyword} /></p>
                      {!row.active && <p className="text-[11px] text-gray-500">Ngừng kinh doanh</p>}
                    </td>
                    <td className="px-4 py-3">{row.size}</td>
                    <td className="px-4 py-3">{row.color}</td>
                    <td className="px-4 py-3 text-right"><span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${stockClass(row.stock)}`}>{row.stock}</span></td>
                    <td className="px-4 py-3 text-right font-semibold text-gray-900">{row.available}</td>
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
      </>
      )}

      {current && (
        <section aria-label="Chi tiết SKU" className="bg-white rounded-2xl border border-gray-100 shadow-sm">
          <div className="border-b border-gray-100 px-6 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button type="button" onClick={() => setSelected(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 -ml-2 rounded-lg text-sm font-medium text-gray-600 hover:text-primary-600 hover:bg-gray-50 whitespace-nowrap">
                <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Quay lại danh sách
              </button>
              <h2 className="text-lg font-bold text-gray-900 truncate">{current.productName} · {current.size} / {current.color}</h2>
              <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${stockClass(current.stock)}`}>Tồn {current.stock}</span>
            </div>
            <button type="button" onClick={() => setSelected(null)} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100" aria-label="Đóng"><X className="w-5 h-5" /></button>
          </div>
          <div className="p-6 space-y-6">
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!current.active} onClick={() => onNewDocument('import', [current])} title={current.active ? 'Nhập hàng' : 'Ngừng kinh doanh: không nhập được'}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 inline-flex items-center gap-1.5 disabled:opacity-40">
                <PackagePlus className="w-4 h-4" /> Nhập hàng
              </button>
              {isAdmin && (
                <button type="button" disabled={current.stock === 0} onClick={() => onNewDocument('dispose', [current])}
                  className="px-4 py-2 rounded-xl border border-red-200 text-red-600 text-sm font-semibold hover:bg-red-50 inline-flex items-center gap-1.5 disabled:opacity-40">
                  <PackageMinus className="w-4 h-4" /> Xuất huỷ
                </button>
              )}
              <button type="button" onClick={() => onHistory(current)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-gray-700 text-sm font-semibold hover:bg-gray-50 inline-flex items-center gap-1.5">
                <History className="w-4 h-4" /> Lịch sử
              </button>
            </div>
            <DetailGrid rows={[
              ['ID (SKU)', <span key="sku" className="font-mono">{current.sku}</span>],
              ['ID sản phẩm', <span key="code" className="font-mono">{current.productCode}</span>],
              ['Tên sản phẩm', current.productName],
              ['Size / màu', `${current.size} / ${current.color}`],
              ['Số tồn', current.stock],
              ['Đang giữ cho đơn online', current.reserved],
              ['Có thể bán', current.available],
              ['Vị trí kệ', current.shelfLocation || '—'],
              ['Trạng thái', current.active ? 'Đang kinh doanh' : 'Ngừng kinh doanh'],
            ]} />
            <p className="text-xs text-gray-500">{AVAILABLE_HELP}</p>
          </div>
        </section>
      )}
    </div>
  );
};

export default StockTab;
