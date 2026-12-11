import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, ImageOff, PackageSearch, Tag, ChevronDown, Edit3, Eye, FolderTree, Palette } from 'lucide-react';
import { adminCategoryApi, adminProductApi } from '../../services/adminApi';
import { assetUrl } from '../../services/apiClient';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import SortHeader from '../../components/shared/SortHeader';
import useListQuery from '../../hooks/useListQuery';
import SearchBox from '../../components/shared/SearchBox';
import DateRangeFilter from '../../components/shared/DateRangeFilter';
import { dateRangeParams } from '../../utils/dateRange';
import Highlight from '../../components/shared/Highlight';
import NoResults from '../../components/shared/NoResults';
import Modal from '../../components/ui/Modal';
import { DetailGrid } from '../../components/admin/Drawer';
import { toCategoryTree, categoryOptionLabel } from '../../utils/categoryTree';
import formatCurrency from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';

/** "199.000 ₫ – 249.000 ₫" from the variants' prices; one price when they are all the same. */
const priceRange = (product) => {
  const min = product.minPrice == null ? null : Number(product.minPrice);
  const max = product.maxPrice == null ? null : Number(product.maxPrice);
  if (min == null && max == null) return null;
  if (min == null || max == null || min === max) return formatCurrency(min ?? max);
  return `${formatCurrency(min)} – ${formatCurrency(max)}`;
};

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

const ProductManagement = () => {
  const list = useListQuery({
    defaults: { categoryId: '', status: '', stock: '', sort: '', from: '', to: '' },
    fetcher: ({ from, to, ...query }, options) => adminProductApi.getProducts({
      ...query, ...dateRangeParams(from, to),
    }, options),
  });
  const { params, setParams, setPage, setSize, result, loading, error, keyword, reload: load } = list;
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [zoomed, setZoomed] = useState(null); // { url, name } of the thumbnail opened full size
  const [viewing, setViewing] = useState(null); // product shown in the detail window

  useEffect(() => {
    adminCategoryApi.getOptions().then(setCategories).catch(() => setCategories([]));
  }, []);

  const items = result?.items || [];
  const onSort = (sort) => setParams({ sort });

  return (
    <div className="list-page space-y-5">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-xl bg-primary-100 text-primary-500 flex items-center justify-center shrink-0"><Tag className="w-5 h-5" /></span>
          <div>
            <h2 className="text-3xl font-bold text-gray-900 leading-tight">Quản lý sản phẩm</h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link to="/admin/categories" className="inline-flex items-center gap-2 rounded-xl border border-warm-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:border-primary-300 hover:text-primary-600">
            <FolderTree className="w-4 h-4" /> Danh mục
          </Link>
          <Link to="/admin/product-attributes" className="inline-flex items-center gap-2 rounded-xl border border-warm-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:border-primary-300 hover:text-primary-600">
            <Palette className="w-4 h-4" /> Size & màu sắc
          </Link>
          <Link to="/admin/products/add" className="btn-primary !rounded-xl inline-flex items-center gap-2">
            <Plus className="w-4 h-4" /> Thêm sản phẩm
          </Link>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-warm-200/70 p-4 flex flex-wrap items-end gap-3">
        <label className="block min-w-[200px] flex-1">
          <span className="block text-xs text-warm-500 mb-1">Tìm kiếm</span>
          <SearchBox {...list.search} placeholder="Tên hoặc mã sản phẩm…" ariaLabel="Tìm sản phẩm" />
        </label>
        <div className="w-40">
          <FilterSelect label="Danh mục" value={params.categoryId} onChange={(event) => setParams({ categoryId: event.target.value })} aria-label="Lọc theo danh mục">
            <option value="">Tất cả danh mục</option>
            {toCategoryTree(categories).map((category) => (
              <option key={category.categoryId} value={category.categoryId}>{categoryOptionLabel(category)}{category.isActive ? '' : ' (ngừng)'}</option>
            ))}
          </FilterSelect>
        </div>
        <div className="w-40">
          <FilterSelect label="Trạng thái" value={params.status} onChange={(event) => setParams({ status: event.target.value })} aria-label="Lọc theo trạng thái">
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang kinh doanh</option>
            <option value="inactive">Ngừng kinh doanh</option>
          </FilterSelect>
        </div>
        <div className="w-40">
          <FilterSelect label="Số lượng" value={params.stock} onChange={(event) => setParams({ stock: event.target.value })} aria-label="Lọc theo số lượng">
            <option value="">Tất cả mức số lượng</option>
            <option value="in">Còn hàng (&gt; 5)</option>
            <option value="low">Sắp hết (1–5)</option>
            <option value="out">Hết hàng</option>
          </FilterSelect>
        </div>
        <div className="min-w-0">
          <span className="block text-xs text-warm-500 mb-1">Ngày tạo</span>
          <DateRangeFilter from={params.from} to={params.to} onChange={setParams} label="" />
        </div>
      </div>

      <div className="list-card bg-white rounded-2xl border border-warm-200/70 overflow-hidden">
        {loading && !result ? <Loading text="Đang tải sản phẩm..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được sản phẩm" message={error.message} onRetry={load} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText="Không có sản phẩm phù hợp" icon={PackageSearch} onClear={list.search.onClear}>
            {!keyword && <p className="text-sm mt-1">Thử đổi bộ lọc hoặc thêm sản phẩm mới.</p>}
          </NoResults>
        ) : (
          <div className={`list-scroll overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-primary-50 text-gray-800">
                <tr>
                  <th className="px-4 py-3.5 font-semibold w-14">STT</th>
                  <th className="px-4 py-3.5 font-semibold">Hình ảnh</th>
                  <th className="px-4 py-3.5 font-semibold">Mã sản phẩm</th>
                  <SortHeader field="name" label="Tên sản phẩm" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3.5 font-semibold">Danh mục</th>
                  <th className="w-44 px-4 py-3.5 font-semibold text-right whitespace-nowrap">Giá</th>
                  <SortHeader field="stock" label="Số lượng tồn" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3.5 font-semibold">Trạng thái</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Chức năng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warm-100">
                {items.map((product, index) => {
                  const [pill, dot, label] = STATUS_PILL[stockState(product)];
                  return (
                    <tr key={product.productId} className={`hover:bg-primary-50/30 ${product.isActive ? '' : 'bg-gray-50/60'}`}>
                      <td className="px-4 py-3 text-warm-500 tabular-nums">{result.page * result.size + index + 1}</td>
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
                      <td className="px-4 py-3 font-mono text-sm font-medium text-gray-700"><Highlight text={product.productCode} keyword={keyword} /></td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-gray-900 max-w-[260px] truncate block"><Highlight text={product.productName} keyword={keyword} /></span>
                        {product.allowCustomization && <span className="text-[11px] text-violet-600">Cho phép custom</span>}
                      </td>
                      <td className="px-4 py-3">
                        {product.categoryName
                          ? <span className={`px-3 py-1 rounded-full text-xs font-medium ${pillClass(product.categoryId)}`}>{product.categoryName}</span>
                          : <span className="text-warm-400">—</span>}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-gray-900">
                        <span className="block whitespace-nowrap font-semibold">{priceRange(product) || <span className="font-normal text-warm-400">—</span>}</span>
                        {(product.pricing?.saleActive || product.pricing?.allowPair) && (
                          <span className="mt-1 flex flex-wrap items-center justify-end gap-1 text-[11px] font-medium">
                            {product.pricing?.saleActive && <span className="rounded-full bg-red-50 px-2 py-0.5 text-red-600">Đang giảm {product.pricing.discountPercent}%</span>}
                            {product.pricing?.allowPair && <span className="rounded-full bg-primary-50 px-2 py-0.5 text-primary-700">Có áo cặp</span>}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-800 tabular-nums">{product.totalStock}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${pill}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />{label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end">
                          <button type="button" onClick={() => setViewing(product)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:border-primary-300 hover:text-primary-600">
                            <Eye className="w-3.5 h-3.5" /> Chi tiết
                          </button>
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

      <Modal open={Boolean(viewing)} size="lg" title={viewing?.productName} onClose={() => setViewing(null)}
        footer={viewing && (
          <button type="button" onClick={() => { const id = viewing.productId; setViewing(null); navigate(`/admin/products/${id}/edit`); }}
            className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold hover:bg-primary-700 inline-flex items-center gap-1.5">
            <Edit3 className="w-4 h-4" /> Sửa sản phẩm
          </button>
        )}>
        {viewing && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-4">
              {viewing.thumbnailUrl
                ? <img src={assetUrl(viewing.thumbnailUrl)} alt={viewing.productName} className="w-20 h-20 rounded-xl object-cover bg-warm-100" />
                : <div className="w-20 h-20 rounded-xl bg-warm-100 flex items-center justify-center"><ImageOff className="w-6 h-6 text-warm-300" /></div>}
              <div className="min-w-0">
                <p className="font-mono text-xs text-gray-500">{viewing.productCode}</p>
                <span className={`mt-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${STATUS_PILL[stockState(viewing)][0]}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${STATUS_PILL[stockState(viewing)][1]}`} />{STATUS_PILL[stockState(viewing)][2]}
                </span>
              </div>
            </div>
            <DetailGrid rows={[
              ['Danh mục', viewing.categoryName || '—'],
              ['Giá bán', priceRange(viewing) || '—'],
              ['Tồn kho', `${viewing.totalStock ?? 0} sản phẩm · ${viewing.variantCount ?? 0} biến thể`],
              ['Màu sắc', viewing.colors?.length ? viewing.colors.join(', ') : '—'],
              ['Kích thước', viewing.sizes?.length ? viewing.sizes.join(', ') : '—'],
              ['Cho phép custom', viewing.allowCustomization ? 'Có' : 'Không'],
              ['Khuyến mãi', viewing.pricing?.saleActive ? `Đang giảm ${viewing.pricing.discountPercent}%` : viewing.pricing?.allowPair ? 'Có áo cặp' : '—'],
              ['Kinh doanh', viewing.isActive ? 'Đang kinh doanh' : 'Ngừng kinh doanh'],
              ['Ngày tạo', formatDateTime(viewing.createdAt, { seconds: false })],
              ['Cập nhật', formatDateTime(viewing.updatedAt, { seconds: false })],
            ]} />
          </div>
        )}
      </Modal>

      <Modal open={Boolean(zoomed)} size="lg" title={zoomed?.name} onClose={() => setZoomed(null)}>
        {zoomed && <img src={zoomed.url} alt={zoomed.name} className="w-full max-h-[70vh] object-contain rounded-xl bg-warm-50" />}
      </Modal>
    </div>
  );
};

export default ProductManagement;
