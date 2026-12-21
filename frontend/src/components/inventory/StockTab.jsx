import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { History, Info, PackageMinus, PackagePlus, PackageSearch } from 'lucide-react';
import { DetailGrid } from '../admin/Drawer';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import Pagination from '../shared/Pagination';
import SortHeader from '../shared/SortHeader';
import RowActions from '../shared/RowActions';
import { inventoryApi } from '../../services/storeApi';
import { getCategories } from '../../services/productApi';
import useListQuery from '../../hooks/useListQuery';
import SearchBox from '../shared/SearchBox';
import Highlight from '../shared/Highlight';
import NoResults from '../shared/NoResults';
import { toCategoryTree, categoryOptionLabel } from '../../utils/categoryTree';
import { formatCurrency } from '../../utils/formatCurrency';
import { DetailWindow } from '../ui';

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
 * "Số tồn" of the one shop. The table keeps what is read at a glance (STT, name + SKU, size, colour, on hand, can sell
 * with "Giữ N" under it); product code, price, shelf and status sit in the eye window, with its actions (receipt,
 * disposal for the admin, history). Filters "Sắp hết" / "Hết hàng" (on hand) and category.
 */
const StockTab = ({ isAdmin, reloadKey, onNewDocument, onHistory }) => {
  const navigate = useNavigate();
  const stockList = useListQuery({
    defaults: { filter: 'all', categoryId: '', sort: '' },
    deps: [reloadKey],
    fetcher: (query, options) => inventoryApi.getStock({ ...query, filter: query.filter === 'all' ? undefined : query.filter }, options),
  });
  const { params, setParams, setPage, setSize, result: data, loading, error, keyword, reload: load } = stockList;
  const [categories, setCategories] = useState([]);
  const [selected, setSelected] = useState(null); // the SKU whose detail window is open

  useEffect(() => {
    getCategories().then(setCategories).catch(() => setCategories([]));
  }, []);

  const counts = data?.counts;
  const rows = data?.items || [];
  // the row as the last list answered (after a receipt the stock changed), else the one that was opened
  const current = selected ? rows.find((row) => row.variantId === selected.variantId) || selected : null;

  // close the window, then open the form / history
  const closeAnd = (action) => () => { setSelected(null); action(); };
  const onSort = (sort) => setParams({ sort });

  return (
    <div className="list-body space-y-4">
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
        <SearchBox {...stockList.search} className="flex-1" placeholder="Tìm theo tên, mã, SKU…" ariaLabel="Tìm sản phẩm" />
      </div>

      <div className="list-card bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !data ? <Loading text="Đang tải số tồn..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được số tồn" message={error.message} onRetry={load} /></div>
        ) : rows.length === 0 ? (
          <NoResults keyword={keyword} emptyText="Không có sản phẩm nào khớp bộ lọc" icon={PackageSearch} onClear={stockList.search.onClear} />
        ) : (
          <div className={`list-scroll overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm min-w-[760px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium w-14">STT</th>
                  <SortHeader field="name" label="Tên sản phẩm" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3 font-medium">Size</th>
                  <th className="px-4 py-3 font-medium">Màu</th>
                  <SortHeader field="stock" label="Số tồn" sort={params.sort} onSort={onSort} align="right" />
                  <HelpHeader label="Có thể bán" help={AVAILABLE_HELP} />
                  <th className="px-4 py-3 font-medium text-right">Chức năng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map((row, index) => (
                  <tr key={row.variantId} className={`hover:bg-gray-50 ${row.active ? '' : 'opacity-60'}`}>
                    <td className="px-4 py-3 text-gray-500 tabular-nums">{data.page * data.size + index + 1}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900"><Highlight text={row.productName} keyword={keyword} /></p>
                      <p className="font-mono text-[11px] text-gray-500"><Highlight text={row.sku} keyword={keyword} /></p>
                      {row.gift && <span className="inline-block mt-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Quà tặng</span>}
                      {!row.active && <p className="text-[11px] text-gray-500">Ngừng kinh doanh</p>}
                    </td>
                    <td className="px-4 py-3">{row.size}</td>
                    <td className="px-4 py-3">{row.color}</td>
                    <td className="px-4 py-3 text-right"><span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${stockClass(row.stock)}`}>{row.stock}</span></td>
                    <td className="px-4 py-3 text-right">
                      <p className="font-semibold text-gray-900">{row.available}</p>
                      {row.reserved > 0 && <p className="text-[11px] text-gray-500">Giữ {row.reserved}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <RowActions onDetail={() => setSelected(row)}
                        onEdit={isAdmin ? () => navigate(`/admin/products/${row.productId}/edit`) : undefined} label={row.sku} />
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

      <DetailWindow open={Boolean(current)} onClose={() => setSelected(null)}
        title={current ? `${current.productName} · ${current.size} / ${current.color}` : ''} description={current?.sku}>
        {current && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!current.active} onClick={closeAnd(() => onNewDocument('import', [current]))} title={current.active ? 'Nhập hàng' : 'Ngừng kinh doanh: không nhập được'}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 inline-flex items-center gap-1.5 disabled:opacity-40">
                <PackagePlus className="w-4 h-4" /> Nhập hàng
              </button>
              {isAdmin && (
                <button type="button" disabled={current.stock === 0} onClick={closeAnd(() => onNewDocument('dispose', [current]))}
                  className="px-4 py-2 rounded-xl border border-red-200 text-red-600 text-sm font-semibold hover:bg-red-50 inline-flex items-center gap-1.5 disabled:opacity-40">
                  <PackageMinus className="w-4 h-4" /> Xuất huỷ
                </button>
              )}
              <button type="button" onClick={closeAnd(() => onHistory(current))}
                className="px-4 py-2 rounded-xl border border-gray-200 text-gray-700 text-sm font-semibold hover:bg-gray-50 inline-flex items-center gap-1.5">
                <History className="w-4 h-4" /> Lịch sử
              </button>
            </div>
            <DetailGrid rows={[
              ['ID (SKU)', <span key="sku" className="font-mono">{current.sku}</span>],
              ['ID sản phẩm', <span key="code" className="font-mono">{current.productCode}</span>],
              ['Size / màu', `${current.size} / ${current.color}`],
              ['Giá bán', current.price != null ? formatCurrency(current.price) : '—'],
              ['Số tồn', current.stock],
              ['Đang giữ cho đơn online', current.reserved],
              ['Có thể bán', current.available],
              ['Vị trí kệ', current.shelfLocation || '—'],
              ['Trạng thái', current.active ? 'Đang kinh doanh' : 'Ngừng kinh doanh'],
            ]} />
            <p className="text-xs text-gray-500">{AVAILABLE_HELP}</p>
          </div>
        )}
      </DetailWindow>
    </div>
  );
};

export default StockTab;
