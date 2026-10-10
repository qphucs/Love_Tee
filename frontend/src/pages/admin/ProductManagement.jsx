import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Edit, Trash2, RotateCcw, ImageOff, PackageSearch } from 'lucide-react';
import { adminCategoryApi, adminProductApi } from '../../services/adminApi';
import { assetUrl } from '../../services/apiClient';
import formatCurrency from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import StatusBadge from '../../components/admin/StatusBadge';
import Notice from '../../components/admin/Notice';
import DiscontinueDialog from '../../components/admin/DiscontinueDialog';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import SortHeader from '../../components/shared/SortHeader';
import useListParams, { useDebouncedSearch } from '../../hooks/useListParams';

const selectClass = 'bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200';

const stockClass = (stock) => (stock === 0 ? 'text-red-600' : stock <= 5 ? 'text-amber-600' : 'text-gray-900');

const ProductManagement = () => {
  const { params, page, size, setParams, setPage, setSize } = useListParams({
    keyword: '', categoryId: '', status: '', stock: '', custom: '', sort: '',
  });
  const applyKeyword = useCallback((keyword) => setParams({ keyword }), [setParams]);
  const [keywordInput, setKeywordInput] = useDebouncedSearch(params.keyword, applyKeyword);
  const [result, setResult] = useState(null);
  const [statistics, setStatistics] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { custom, ...filters } = params;
      setResult(await adminProductApi.getProducts({ ...filters, allowCustomization: custom || undefined, page, size }));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [params, page, size]);

  const loadStatistics = useCallback(() => {
    adminProductApi.getStatistics().then(setStatistics).catch(() => setStatistics(null));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    loadStatistics();
    adminCategoryApi.getOptions().then(setCategories).catch(() => setCategories([]));
  }, [loadStatistics]);

  const statusDone = (message) => {
    setStatusTarget(null);
    setNotice({ type: 'success', text: message });
    load();
    loadStatistics();
  };

  const items = result?.items || [];
  const onSort = (sort) => setParams({ sort });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Quản lý Sản phẩm</h2>
          <p className="text-sm text-gray-500">Xoá = ngừng kinh doanh (xoá mềm): tồn kho về 0, dữ liệu và hoá đơn cũ vẫn giữ.</p>
        </div>
        <div className="flex gap-3">
          <Link to="/admin/categories" className="px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-50">Danh mục</Link>
          <Link to="/admin/products/add" className="px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-primary-700 shadow-sm">
            <Plus className="w-4 h-4" /> Thêm sản phẩm
          </Link>
        </div>
      </div>

      <Notice notice={notice} onClose={() => setNotice(null)} />

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-6 pb-6 border-b border-gray-100">
          <div><p className="text-sm text-gray-500 mb-1">Tổng sản phẩm</p><p className="text-2xl font-bold text-gray-900">{statistics?.totalProducts ?? '—'}</p></div>
          <div><p className="text-sm text-gray-500 mb-1">Đang kinh doanh</p><p className="text-2xl font-bold text-green-600">{statistics?.activeProducts ?? '—'}</p></div>
          <div><p className="text-sm text-gray-500 mb-1">Ngừng kinh doanh</p><p className="text-2xl font-bold text-gray-500">{statistics?.inactiveProducts ?? '—'}</p></div>
          <div><p className="text-sm text-gray-500 mb-1">Biến thể hết hàng</p><p className="text-2xl font-bold text-red-600">{statistics?.outOfStockVariants ?? '—'}</p></div>
        </div>

        <div className="flex flex-col xl:flex-row justify-between gap-4">
          <div className="relative w-full xl:w-96">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)}
              placeholder="Tìm theo mã SP, tên, SKU, mã vạch..." aria-label="Tìm sản phẩm"
              className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
          </div>
          <div className="flex flex-wrap gap-2">
            <select value={params.categoryId} onChange={(event) => setParams({ categoryId: event.target.value })} className={selectClass} aria-label="Lọc theo danh mục">
              <option value="">Tất cả danh mục</option>
              {categories.map((category) => (
                <option key={category.categoryId} value={category.categoryId}>{category.categoryName}{category.isActive ? '' : ' (ngừng)'}</option>
              ))}
            </select>
            <select value={params.status} onChange={(event) => setParams({ status: event.target.value })} className={selectClass} aria-label="Lọc theo trạng thái">
              <option value="">Mọi trạng thái</option>
              <option value="active">Đang kinh doanh</option>
              <option value="inactive">Ngừng kinh doanh</option>
            </select>
            <select value={params.stock} onChange={(event) => setParams({ stock: event.target.value })} className={selectClass} aria-label="Lọc theo tồn kho">
              <option value="">Mọi tình trạng tồn</option>
              <option value="in">Còn hàng (&gt; 5)</option>
              <option value="low">Sắp hết (1–5)</option>
              <option value="out">Hết hàng</option>
            </select>
            <select value={params.custom} onChange={(event) => setParams({ custom: event.target.value })} className={selectClass} aria-label="Lọc theo cho phép custom">
              <option value="">Custom: tất cả</option>
              <option value="true">Cho phép custom</option>
              <option value="false">Không custom</option>
            </select>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {loading && !result ? <Loading text="Đang tải sản phẩm..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được sản phẩm" message={error.message} onRetry={load} /></div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <PackageSearch className="w-10 h-10 mx-auto mb-3 text-gray-300" />
            <p className="font-medium text-gray-700">Không có sản phẩm phù hợp</p>
            <p className="text-sm mt-1">Thử đổi từ khóa/bộ lọc hoặc thêm sản phẩm mới.</p>
          </div>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Ảnh</th>
                  <SortHeader field="code" label="Mã" sort={params.sort} onSort={onSort} />
                  <SortHeader field="name" label="Sản phẩm" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3 font-medium">Danh mục</th>
                  <SortHeader field="price" label="Giá bán" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3 font-medium text-right">Biến thể</th>
                  <SortHeader field="stock" label="Tổng tồn" sort={params.sort} onSort={onSort} align="right" />
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <SortHeader field="createdAt" label="Ngày tạo" sort={params.sort} onSort={onSort} first="desc" />
                  <th className="px-4 py-3 font-medium text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((product) => (
                  <tr key={product.productId} className={`hover:bg-gray-50 ${product.isActive ? '' : 'bg-gray-50/50'}`}>
                    <td className="px-4 py-3">
                      <div className="w-10 h-10 rounded-lg overflow-hidden bg-gray-100 flex items-center justify-center">
                        {product.thumbnailUrl ? <img src={assetUrl(product.thumbnailUrl)} alt={product.productName} className="w-full h-full object-cover" />
                          : <ImageOff className="w-4 h-4 text-gray-300" />}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-700">{product.productCode}</td>
                    <td className="px-4 py-3">
                      <Link to={`/admin/products/${product.productId}/edit`} className="font-medium text-gray-900 hover:text-primary-600 max-w-[240px] truncate block">{product.productName}</Link>
                      {product.allowCustomization && <span className="text-[11px] text-purple-600">Cho phép custom</span>}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{product.categoryName || '—'}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {formatCurrency(product.minPrice)}
                      {Number(product.maxPrice) !== Number(product.minPrice) && ` - ${formatCurrency(product.maxPrice)}`}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-700">{product.variantCount}</td>
                    <td className={`px-4 py-3 text-right font-semibold ${stockClass(product.totalStock)}`}>{product.totalStock}</td>
                    <td className="px-4 py-3"><StatusBadge active={product.isActive} activeText="Đang kinh doanh" inactiveText="Ngừng kinh doanh" /></td>
                    <td className="px-4 py-3 text-xs text-gray-500">{formatDateTime(product.createdAt, { seconds: false })}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1 text-gray-400">
                        <Link to={`/admin/products/${product.productId}/edit`} className="p-1.5 hover:text-primary-600" title="Chi tiết / sửa" aria-label={`Sửa ${product.productName}`}>
                          <Edit className="w-4 h-4" />
                        </Link>
                        {product.isActive ? (
                          <button type="button" onClick={() => setStatusTarget({ kind: 'product', id: product.productId, code: product.productCode, name: product.productName, isActive: true })}
                            className="p-1.5 hover:text-red-600" title="Xoá (ngừng kinh doanh)" aria-label={`Ngừng kinh doanh ${product.productName}`}>
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <button type="button" onClick={() => setStatusTarget({ kind: 'product', id: product.productId, code: product.productCode, name: product.productName, isActive: false })}
                            className="p-1.5 hover:text-green-600" title="Kinh doanh lại" aria-label={`Kinh doanh lại ${product.productName}`}>
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {result && !error && (
          <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
            onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>

      <DiscontinueDialog target={statusTarget} onDone={statusDone} onCancel={() => setStatusTarget(null)} />
    </div>
  );
};

export default ProductManagement;
