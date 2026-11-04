import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Edit, Eye, Trash2, RotateCcw, ImageOff, PackageSearch, Tag, ChevronDown } from 'lucide-react';
import { adminCategoryApi, adminProductApi } from '../../services/adminApi';
import { assetUrl } from '../../services/apiClient';
import formatCurrency from '../../utils/formatCurrency';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import SortHeader from '../../components/shared/SortHeader';
import useListQuery from '../../hooks/useListQuery';
import useProductStatusChange from '../../hooks/useProductStatusChange';
import SearchBox from '../../components/shared/SearchBox';
import Highlight from '../../components/shared/Highlight';
import NoResults from '../../components/shared/NoResults';
import Modal from '../../components/ui/Modal';
import { toCategoryTree, categoryOptionLabel } from '../../utils/categoryTree';

const selectClass = 'w-full bg-white border border-warm-200 rounded-xl pl-3 pr-9 py-2.5 text-sm text-gray-700 appearance-none focus:outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-100';

/** Select with the small label above it and a chevron, as in the design. */
const FilterSelect = ({ label, children, ...props }) => (
  <label className="block min-w-0">
    <span className="block text-xs text-warm-500 mb-1">{label}</span>
    <span className="relative block">
      <select className={selectClass} {...props}>{children}</select>
      <ChevronDown className="w-4 h-4 text-warm-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
    </span>
  </label>
);

// A stable pastel pill per category, like the colored category tags of the design
const PILLS = [
  'bg-primary-100 text-primary-700', 'bg-violet-100 text-violet-700', 'bg-pink-100 text-pink-700',
  'bg-emerald-100 text-emerald-700', 'bg-sky-100 text-sky-700', 'bg-amber-100 text-amber-700', 'bg-teal-100 text-teal-700',
];
const pillClass = (categoryId) => PILLS[Math.abs(Number(categoryId) || 0) % PILLS.length];

const STATUS_PILL = {
  ok: ['bg-emerald-50 text-emerald-700', 'bg-emerald-500', 'Còn hàng'],
  low: ['bg-amber-50 text-amber-700', 'bg-amber-500', 'Sắp hết hàng'],
  out: ['bg-red-50 text-red-700', 'bg-red-500', 'Hết hàng'],
  off: ['bg-gray-100 text-gray-500', 'bg-gray-400', 'Ngừng kinh doanh'],
};
const stockState = (product) => (!product.isActive ? 'off' : product.totalStock === 0 ? 'out' : product.totalStock <= 5 ? 'low' : 'ok');

/** "120.000 ₫" or "120.000 ₫ - 150.000 ₫" when the variants differ. */
const moneyRange = (min, max) => (Number(min) === Number(max) ? formatCurrency(min) : `${formatCurrency(min)} - ${formatCurrency(max)}`);

const iconButton ='w-9 h-9 inline-flex items-center justify-center rounded-lg border border-warm-200 text-gray-500 hover:text-primary-600 hover:border-primary-200 hover:bg-primary-50 transition-colors';

const ProductManagement = () => {
  const list = useListQuery({
    defaults: { categoryId: '', status: '', stock: '', custom: '', sort: '' },
    fetcher: ({ custom, ...query }, options) => adminProductApi.getProducts({ ...query, allowCustomization: custom || undefined }, options),
  });
  const { params, setParams, setPage, setSize, result, loading, error, keyword, reload: load, refresh } = list;
  const changeStatus = useProductStatusChange();
  const [statistics, setStatistics] = useState(null);
  const [categories, setCategories] = useState([]);
  const [zoomed, setZoomed] = useState(null); // { url, name } of the thumbnail opened full size

  const loadStatistics = useCallback(() => {
    adminProductApi.getStatistics().then(setStatistics).catch(() => setStatistics(null));
  }, []);

  useEffect(() => {
    loadStatistics();
    adminCategoryApi.getOptions().then(setCategories).catch(() => setCategories([]));
  }, [loadStatistics]);

  // POS cart holds are shared across browser tabs; update the visible product count as soon as a cart changes.
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key !== 'lovetee_pos_stock_updated') return;
      refresh();
      loadStatistics();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [loadStatistics, refresh]);

  const toggleStatus = async (product) => {
    const changed = await changeStatus({ kind: 'product', id: product.productId, code: product.productCode, name: product.productName, isActive: product.isActive });
    if (!changed) return;
    load();
    loadStatistics();
  };

  const items = result?.items || [];
  const onSort = (sort) => setParams({ sort });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-xl bg-primary-100 text-primary-500 flex items-center justify-center shrink-0"><Tag className="w-5 h-5" /></span>
          <div>
            <h2 className="text-2xl font-bold text-gray-900 leading-tight">Quản lý sản phẩm</h2>
            <p className="text-sm text-warm-500">Danh sách và quản lý tất cả sản phẩm trong cửa hàng. Xoá = ngừng kinh doanh, dữ liệu và hoá đơn cũ vẫn giữ.</p>
          </div>
        </div>
        <Link to="/admin/products/add" className="btn-primary !rounded-xl inline-flex items-center gap-2 shrink-0">
          <Plus className="w-4 h-4" /> Thêm sản phẩm
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-warm-200/70 p-4 sm:p-5 space-y-4">
        <div className="grid gap-3 items-end [grid-template-columns:repeat(auto-fit,minmax(170px,1fr))]">
          <div className="min-w-0 sm:col-span-2">
            <span className="block text-xs text-warm-500 mb-1">Tìm kiếm</span>
            <SearchBox {...list.search} placeholder="Tên, ID sản phẩm…" ariaLabel="Tìm sản phẩm" />
          </div>
            <FilterSelect label="Danh mục" value={params.categoryId} onChange={(event) => setParams({ categoryId: event.target.value })} aria-label="Lọc theo danh mục">
              <option value="">Tất cả danh mục</option>
              {toCategoryTree(categories).map((category) => (
                <option key={category.categoryId} value={category.categoryId}>{categoryOptionLabel(category)}{category.isActive ? '' : ' (ngừng)'}</option>
              ))}
            </FilterSelect>
            <FilterSelect label="Trạng thái" value={params.status} onChange={(event) => setParams({ status: event.target.value })} aria-label="Lọc theo trạng thái">
              <option value="">Tất cả trạng thái</option>
              <option value="active">Đang kinh doanh</option>
              <option value="inactive">Ngừng kinh doanh</option>
            </FilterSelect>
            <FilterSelect label="Số lượng" value={params.stock} onChange={(event) => setParams({ stock: event.target.value })} aria-label="Lọc theo số lượng">
              <option value="">Tất cả mức số lượng</option>
              <option value="in">Còn hàng (&gt; 5)</option>
              <option value="low">Sắp hết (1–5)</option>
              <option value="out">Hết hàng</option>
            </FilterSelect>
            <FilterSelect label="Cho phép custom" value={params.custom} onChange={(event) => setParams({ custom: event.target.value })} aria-label="Lọc theo cho phép custom">
              <option value="">Tất cả</option>
              <option value="true">Cho phép custom</option>
              <option value="false">Không custom</option>
            </FilterSelect>
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-2 pt-4 border-t border-warm-100 text-sm">
              <div><dt className="text-xs text-warm-500">Tổng sản phẩm</dt><dd className="font-bold text-gray-900">{statistics?.totalProducts ?? '—'}</dd></div>
              <div><dt className="text-xs text-warm-500">Đang kinh doanh</dt><dd className="font-bold text-emerald-600">{statistics?.activeProducts ?? '—'}</dd></div>
              <div><dt className="text-xs text-warm-500">Ngừng kinh doanh</dt><dd className="font-bold text-gray-500">{statistics?.inactiveProducts ?? '—'}</dd></div>
              <div><dt className="text-xs text-warm-500">Biến thể hết hàng</dt><dd className="font-bold text-red-600">{statistics?.outOfStockVariants ?? '—'}</dd></div>
              <div><dt className="text-xs text-warm-500">Bán được theo cặp</dt><dd className="font-bold text-primary-600">{statistics?.pairProducts ?? '—'}</dd></div>
        </dl>
      </div>

      <div className="bg-white rounded-2xl border border-warm-200/70 overflow-hidden">
        {loading && !result ? <Loading text="Đang tải sản phẩm..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được sản phẩm" message={error.message} onRetry={load} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText="Không có sản phẩm phù hợp" icon={PackageSearch} onClear={list.search.onClear}>
            {!keyword && <p className="text-sm mt-1">Thử đổi bộ lọc hoặc thêm sản phẩm mới.</p>}
          </NoResults>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-primary-50/70 text-gray-800">
                <tr>
                  <SortHeader field="code" label="ID" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3.5 font-semibold">Hình ảnh</th>
                  <SortHeader field="name" label="Tên sản phẩm" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3.5 font-semibold">Danh mục</th>
                  <SortHeader field="price" label="Giá bán" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3.5 font-semibold" title="Giá vốn = bình quân các lần nhập hàng; lãi = giá bán − giá vốn, tính trên 1 cái">Giá vốn / Lãi</th>
                  <SortHeader field="stock" label="Số lượng" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3.5 font-semibold">Bán theo</th>
                  <th className="px-4 py-3.5 font-semibold">Trạng thái</th>
                  <th className="px-4 py-3.5 font-semibold text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warm-100">
                {items.map((product) => {
                  const [pill, dot, label] = STATUS_PILL[stockState(product)];
                  return (
                    <tr key={product.productId} className={`hover:bg-primary-50/30 ${product.isActive ? '' : 'bg-gray-50/60'}`}>
                      <td className="px-4 py-3 font-mono text-xs text-gray-600"><Highlight text={product.productCode} keyword={keyword} /></td>
                      <td className="px-4 py-3">
                        {product.thumbnailUrl ? (
                          <button type="button" onClick={() => setZoomed({ url: assetUrl(product.thumbnailUrl), name: product.productName })}
                            className="block w-14 h-14 aspect-square rounded-xl overflow-hidden bg-warm-100 cursor-zoom-in ring-primary-300 hover:ring-2 transition"
                            title="Phóng to ảnh" aria-label={`Phóng to ảnh ${product.productName}`}>
                            <img src={assetUrl(product.thumbnailUrl)} alt={product.productName} className="w-full h-full object-cover" />
                          </button>
                        ) : (
                          <div className="w-14 h-14 aspect-square rounded-xl bg-warm-100 flex items-center justify-center">
                            <ImageOff className="w-5 h-5 text-warm-300" />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Link to={`/admin/products/${product.productId}/edit`} className="font-semibold text-gray-900 hover:text-primary-600 max-w-[260px] truncate block"><Highlight text={product.productName} keyword={keyword} /></Link>
                        {product.allowCustomization && <span className="text-[11px] text-violet-600">Cho phép custom</span>}
                      </td>
                      <td className="px-4 py-3">
                        {product.categoryName
                          ? <span className={`px-3 py-1 rounded-full text-xs font-medium ${pillClass(product.categoryId)}`}>{product.categoryName}</span>
                          : <span className="text-warm-400">—</span>}
                      </td>
                      <td className="px-4 py-3 font-bold text-gray-900">
                        {formatCurrency(product.minPrice)}
                        {Number(product.maxPrice) !== Number(product.minPrice) && <span className="font-medium text-gray-500"> - {formatCurrency(product.maxPrice)}</span>}
                      </td>
                      <td className="px-4 py-3">
                        {product.minCost == null ? (
                          <>
                            <span className="text-xs text-warm-400">Chưa có giá vốn</span>
                            {product.isActive && (
                              <Link to={`/admin/inventory?tab=documents&new=import&productCode=${product.productCode}`}
                                className="block text-xs font-medium text-emerald-600 hover:underline">Nhập hàng</Link>
                            )}
                          </>
                        ) : (
                          <>
                            <span className="text-gray-700">{moneyRange(product.minCost, product.maxCost)}</span>
                            <p className={`text-xs font-semibold ${Number(product.minMargin) < 0 ? 'text-red-600' : 'text-green-600'}`}>
                              {Number(product.minMargin) < 0 ? 'Có biến thể bán lỗ' : `Lãi ${moneyRange(product.minMargin, product.maxMargin)}`}
                            </p>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-800 tabular-nums">{product.totalStock}</td>
                      <td className="px-4 py-3">
                        {product.allowPair ? (
                          <>
                            <span className="text-gray-800">Lẻ + Cặp</span>
                            <p className="text-xs text-warm-500">Giá cặp {formatCurrency(product.effectivePairPrice)}</p>
                          </>
                        ) : <span className="text-gray-600">Chỉ bán lẻ</span>}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${pill}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />{label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-center gap-2">
                          <Link to={`/admin/products/${product.productId}/edit`} className={iconButton} title="Chi tiết / sửa" aria-label={`Sửa ${product.productName}`}>
                            <Edit className="w-4 h-4" />
                          </Link>
                          <Link to={`/products/${product.productId}`} target="_blank" rel="noreferrer" className={iconButton} title="Xem trên cửa hàng" aria-label={`Xem ${product.productName} trên cửa hàng`}>
                            <Eye className="w-4 h-4" />
                          </Link>
                          {product.isActive ? (
                            <button type="button" onClick={() => toggleStatus(product)} className={`${iconButton} hover:!text-red-600 hover:!border-red-200 hover:!bg-red-50`}
                              title="Xoá (ngừng kinh doanh)" aria-label={`Ngừng kinh doanh ${product.productName}`}>
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ) : (
                            <button type="button" onClick={() => toggleStatus(product)} className={`${iconButton} hover:!text-emerald-600 hover:!border-emerald-200 hover:!bg-emerald-50`}
                              title="Kinh doanh lại" aria-label={`Kinh doanh lại ${product.productName}`}>
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {result && !error && (
          <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
            onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>

      <Modal open={Boolean(zoomed)} size="lg" title={zoomed?.name} onClose={() => setZoomed(null)}>
        {zoomed && <img src={zoomed.url} alt={zoomed.name} className="w-full max-h-[70vh] object-contain rounded-xl bg-warm-50" />}
      </Modal>
    </div>
  );
};

export default ProductManagement;
