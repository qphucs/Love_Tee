import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Edit, EyeOff, Eye, ImageOff, PackageSearch, RotateCw } from 'lucide-react';
import { adminCategoryApi, adminProductApi } from '../../services/adminApi';
import formatCurrency from '../../utils/formatCurrency';
import colorSwatch from '../../utils/colorSwatch';
import StatusBadge from '../../components/admin/StatusBadge';
import AdminPagination from '../../components/admin/AdminPagination';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import Notice from '../../components/admin/Notice';
import Loading from '../../components/shared/Loading';

const PAGE_SIZE = 10;

const ProductManagement = () => {
  const [keywordInput, setKeywordInput] = useState('');
  const [filters, setFilters] = useState({ keyword: '', categoryId: '', status: '', sort: 'newest' });
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(null);
  const [statistics, setStatistics] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [pendingToggle, setPendingToggle] = useState(null); // product waiting for hide/show confirmation
  const [toggling, setToggling] = useState(false);

  // Debounce the search box so the API is not called on every key press.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) => (current.keyword === keywordInput.trim() ? current : { ...current, keyword: keywordInput.trim() }));
      setPage(0);
    }, 400);
    return () => clearTimeout(timer);
  }, [keywordInput]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminProductApi.getProducts({ ...filters, page, pageSize: PAGE_SIZE });
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  const loadStatistics = useCallback(() => {
    adminProductApi.getStatistics().then(setStatistics).catch(() => setStatistics(null));
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    loadStatistics();
    adminCategoryApi.getCategories().then(setCategories).catch(() => setCategories([]));
  }, [loadStatistics]);

  const changeFilter = (name, value) => {
    setFilters((current) => ({ ...current, [name]: value }));
    setPage(0);
  };

  const confirmToggle = async () => {
    if (!pendingToggle) return;
    const nextActive = !pendingToggle.isActive;
    setToggling(true);
    try {
      await adminProductApi.updateProductStatus(pendingToggle.productId, nextActive);
      setNotice({
        type: 'success',
        text: `${nextActive ? 'Đã hiện' : 'Đã ẩn'} sản phẩm "${pendingToggle.productName}".`,
      });
      setPendingToggle(null);
      loadProducts();
      loadStatistics();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
      setPendingToggle(null);
    } finally {
      setToggling(false);
    }
  };

  const items = result?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 className="text-xl font-bold text-gray-900">Quản lý Sản phẩm</h2>
        <div className="flex gap-3">
          <Link
            to="/admin/categories"
            className="px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors"
          >
            Danh mục
          </Link>
          <Link
            to="/admin/products/add"
            className="px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-primary-700 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" /> Thêm sản phẩm
          </Link>
        </div>
      </div>

      <Notice notice={notice} onClose={() => setNotice(null)} />

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-6 pb-6 border-b border-gray-100">
          <div>
            <p className="text-sm text-gray-500 mb-1">Tổng sản phẩm</p>
            <p className="text-2xl font-bold text-gray-900">{statistics?.totalProducts ?? '—'}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500 mb-1">Đang bán</p>
            <p className="text-2xl font-bold text-green-600">{statistics?.activeProducts ?? '—'}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500 mb-1">Đã ẩn</p>
            <p className="text-2xl font-bold text-gray-500">{statistics?.inactiveProducts ?? '—'}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500 mb-1">Biến thể hết hàng</p>
            <p className="text-2xl font-bold text-red-600">{statistics?.outOfStockVariants ?? '—'}</p>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row justify-between gap-4">
          <div className="relative w-full lg:w-96">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              placeholder="Tìm theo tên hoặc slug..."
              className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <select
              value={filters.categoryId}
              onChange={(event) => changeFilter('categoryId', event.target.value)}
              className="bg-white border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
              aria-label="Lọc theo danh mục"
            >
              <option value="">Tất cả danh mục</option>
              {categories.map((category) => (
                <option key={category.categoryId} value={category.categoryId}>
                  {category.categoryName}{category.isActive ? '' : ' (đã ẩn)'}
                </option>
              ))}
            </select>
            <select
              value={filters.status}
              onChange={(event) => changeFilter('status', event.target.value)}
              className="bg-white border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
              aria-label="Lọc theo trạng thái"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="active">Đang bán</option>
              <option value="inactive">Đã ẩn</option>
            </select>
            <select
              value={filters.sort}
              onChange={(event) => changeFilter('sort', event.target.value)}
              className="bg-white border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
              aria-label="Sắp xếp"
            >
              <option value="newest">Mới nhất</option>
              <option value="name_asc">Tên A-Z</option>
              <option value="price_asc">Giá tăng dần</option>
              <option value="price_desc">Giá giảm dần</option>
            </select>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <Loading text="Đang tải sản phẩm..." />
        ) : error ? (
          <div className="p-10 text-center">
            <p className="text-red-600 text-sm mb-4">Không tải được sản phẩm: {error}</p>
            <button
              type="button"
              onClick={loadProducts}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-900 text-white text-sm"
            >
              <RotateCw className="w-4 h-4" /> Thử lại
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <PackageSearch className="w-10 h-10 mx-auto mb-3 text-gray-300" />
            <p className="font-medium text-gray-700">Không có sản phẩm phù hợp</p>
            <p className="text-sm mt-1">Thử đổi từ khóa/bộ lọc hoặc thêm sản phẩm mới.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-6 py-4 font-medium">Sản phẩm</th>
                  <th className="px-6 py-4 font-medium">Danh mục</th>
                  <th className="px-6 py-4 font-medium">Giá bán</th>
                  <th className="px-6 py-4 font-medium">Size/Màu</th>
                  <th className="px-6 py-4 font-medium">Tồn kho</th>
                  <th className="px-6 py-4 font-medium">Trạng thái</th>
                  <th className="px-6 py-4 font-medium text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((product) => (
                  <tr key={product.productId} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg overflow-hidden bg-gray-100 shrink-0 flex items-center justify-center">
                          {product.thumbnailUrl ? (
                            <img src={product.thumbnailUrl} alt={product.productName} className="w-full h-full object-cover" />
                          ) : (
                            <ImageOff className="w-4 h-4 text-gray-300" />
                          )}
                        </div>
                        <div>
                          <p className="font-medium text-gray-900 max-w-[220px] truncate">{product.productName}</p>
                          <p className="text-xs text-gray-500">{product.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-gray-600">{product.categoryName || '—'}</td>
                    <td className="px-6 py-4 font-medium text-gray-900">
                      {formatCurrency(product.minPrice)}
                      {Number(product.maxPrice) !== Number(product.minPrice) && ` - ${formatCurrency(product.maxPrice)}`}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        <span className="text-xs text-gray-500">
                          {product.variantCount} biến thể{product.sizes?.length ? ` · ${product.sizes.join(', ')}` : ''}
                        </span>
                        <div className="flex gap-1">
                          {(product.colors || []).map((color) => (
                            <span
                              key={color}
                              title={color}
                              className="w-3 h-3 rounded-full border border-gray-200"
                              style={{ backgroundColor: colorSwatch(color) }}
                            />
                          ))}
                        </div>
                      </div>
                    </td>
                    <td className={`px-6 py-4 font-medium ${product.totalStock > 0 ? 'text-gray-900' : 'text-red-600'}`}>
                      {product.totalStock}
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge active={product.isActive} />
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2 text-gray-400">
                        <Link
                          to={`/admin/products/${product.productId}/edit`}
                          className="hover:text-primary-600 p-1"
                          title="Sửa sản phẩm"
                          aria-label={`Sửa ${product.productName}`}
                        >
                          <Edit className="w-4 h-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setPendingToggle(product)}
                          className={`p-1 ${product.isActive ? 'hover:text-red-600' : 'hover:text-green-600'}`}
                          title={product.isActive ? 'Ẩn sản phẩm' : 'Hiện sản phẩm'}
                          aria-label={product.isActive ? `Ẩn ${product.productName}` : `Hiện ${product.productName}`}
                        >
                          {product.isActive ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && !error && result && (
          <AdminPagination
            page={result.page}
            pageSize={result.size}
            totalItems={result.totalItems}
            totalPages={result.totalPages}
            onPageChange={setPage}
            itemLabel="sản phẩm"
          />
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        title={pendingToggle?.isActive ? 'Ẩn sản phẩm?' : 'Hiện sản phẩm?'}
        message={pendingToggle?.isActive
          ? `"${pendingToggle?.productName}" sẽ không còn hiển thị và không thể mua trên cửa hàng. Dữ liệu và đơn hàng cũ vẫn được giữ nguyên.`
          : `"${pendingToggle?.productName}" sẽ hiển thị lại trên cửa hàng.`}
        confirmText={pendingToggle?.isActive ? 'Ẩn sản phẩm' : 'Hiện sản phẩm'}
        danger={pendingToggle?.isActive}
        loading={toggling}
        onConfirm={confirmToggle}
        onCancel={() => setPendingToggle(null)}
      />
    </div>
  );
};

export default ProductManagement;
