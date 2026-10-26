import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Filter, LayoutGrid, List, X, PackageSearch, ChevronLeft, ChevronRight } from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';
import { MoneyInput } from '../components/ui/NumberInput';
import { formatNumber } from '../utils/numberFormat';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import EmptyState from '../components/shared/EmptyState';
import { getCategories, getProducts, PRODUCT_SORTS } from '../services/productApi';

const PAGE_SIZE = 12;
const SIZE_OPTIONS = ['S', 'M', 'L', 'XL', 'XXL', 'Free'];
// values of API v2 (sort=field,direction); createdAt,desc is the default
const SORT_OPTIONS = [
  { value: 'createdAt,desc', label: 'Mới nhất' },
  { value: 'price,asc', label: 'Giá tăng dần' },
  { value: 'price,desc', label: 'Giá giảm dần' },
  { value: 'name,asc', label: 'Tên A-Z' },
];
const DEFAULT_SORT = SORT_OPTIONS[0].value;
// Filters kept in the URL so links like /products?keyword=hoodie work and survive reloads.
const FILTER_KEYS = ['keyword', 'categoryId', 'size', 'minPrice', 'maxPrice', 'allowCustomization', 'sort', 'page'];

const ProductList = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState('grid');
  const [categories, setCategories] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // numbers (null = no limit); the URL keeps plain digits
  const [priceInput, setPriceInput] = useState(() => ({
    minPrice: searchParams.get('minPrice') ? Number(searchParams.get('minPrice')) : null,
    maxPrice: searchParams.get('maxPrice') ? Number(searchParams.get('maxPrice')) : null,
  }));
  const [priceError, setPriceError] = useState('');

  const filters = Object.fromEntries(FILTER_KEYS.map((key) => [key, searchParams.get(key) || '']));
  const page = Number(filters.page) || 0;
  const queryKey = searchParams.toString();

  const updateFilters = (changes, { resetPage = true } = {}) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => {
      if (value === '' || value === null || value === undefined) next.delete(key);
      else next.set(key, value);
    });
    if (resetPage) next.delete('page');
    setSearchParams(next);
  };

  const loadProducts = useCallback(async () => {
    const params = Object.fromEntries(new URLSearchParams(queryKey));
    setLoading(true);
    setError('');
    try {
      const data = await getProducts({
        keyword: params.keyword,
        categoryId: params.categoryId,
        clothingSize: params.size,
        minPrice: params.minPrice,
        maxPrice: params.maxPrice,
        allowCustomization: params.allowCustomization,
        // an old link (?sort=price_asc) falls back to the default instead of failing
        sort: PRODUCT_SORTS.includes(params.sort) ? params.sort : DEFAULT_SORT,
        page: Number(params.page) || 0,
        size: PAGE_SIZE,
      });
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [queryKey]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    getCategories().then(setCategories).catch(() => setCategories([]));
  }, []);

  const applyPrice = (event) => {
    event.preventDefault();
    if (priceInput.minPrice != null && priceInput.maxPrice != null && priceInput.minPrice > priceInput.maxPrice) {
      setPriceError('Giá "Từ" phải nhỏ hơn hoặc bằng giá "Đến"');
      return;
    }
    setPriceError('');
    updateFilters({ minPrice: priceInput.minPrice ?? '', maxPrice: priceInput.maxPrice ?? '' });
  };

  const clearFilters = () => {
    setPriceInput({ minPrice: null, maxPrice: null });
    setSearchParams(new URLSearchParams());
  };

  const activeCategory = categories.find((category) => String(category.categoryId) === filters.categoryId);
  const activeChips = [
    filters.keyword && { key: 'keyword', label: `Từ khóa: ${filters.keyword}` },
    activeCategory && { key: 'categoryId', label: `Danh mục: ${activeCategory.categoryName}` },
    filters.size && { key: 'size', label: `Size: ${filters.size}` },
    filters.allowCustomization === 'true' && { key: 'allowCustomization', label: 'Áo custom' },
    (filters.minPrice || filters.maxPrice) && {
      key: 'price',
      label: `Giá: ${formatNumber(filters.minPrice || 0)} - ${filters.maxPrice ? formatNumber(filters.maxPrice) : '∞'} ₫`,
    },
  ].filter(Boolean);

  const removeChip = (key) => {
    if (key === 'price') {
      setPriceInput({ minPrice: null, maxPrice: null });
      updateFilters({ minPrice: '', maxPrice: '' });
    } else {
      updateFilters({ [key]: '' });
    }
  };

  const items = result?.items || [];
  const totalPages = result?.totalPages || 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <nav className="text-sm text-gray-500 mb-8">
        Trang chủ <span className="mx-2">/</span> <span className="text-gray-900 font-medium">Bộ sưu tập</span>
      </nav>

      <div className="flex flex-col lg:flex-row gap-8">
        <aside className="w-full lg:w-64 flex-shrink-0">
          <div className="bg-white p-6 rounded-2xl shadow-soft border border-gray-100">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-gray-100">
              <span className="flex items-center gap-2 font-bold text-gray-900">
                <Filter className="w-5 h-5" /> Bộ lọc
              </span>
              {activeChips.length > 0 && (
                <button type="button" onClick={clearFilters} className="text-xs text-primary-600 font-medium hover:underline">
                  Xóa lọc
                </button>
              )}
            </div>

            <div className="space-y-6">
              <div>
                <h4 className="font-semibold text-gray-900 mb-3 text-sm">Danh mục</h4>
                <div className="space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="category"
                      checked={!filters.categoryId}
                      onChange={() => updateFilters({ categoryId: '' })}
                      className="text-primary-500 focus:ring-primary-500"
                    />
                    <span className="text-sm text-gray-600">Tất cả</span>
                  </label>
                  {categories.map((category) => (
                    <label key={category.categoryId} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="category"
                        checked={filters.categoryId === String(category.categoryId)}
                        onChange={() => updateFilters({ categoryId: category.categoryId })}
                        className="text-primary-500 focus:ring-primary-500"
                      />
                      <span className="text-sm text-gray-600">{category.categoryName}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-3 text-sm">Kích cỡ</h4>
                <div className="flex flex-wrap gap-2">
                  {SIZE_OPTIONS.map((size) => {
                    const selected = filters.size === size;
                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => updateFilters({ size: selected ? '' : size })}
                        className={`min-w-10 h-10 px-2 rounded-xl border text-sm font-medium transition-colors ${selected
                          ? 'border-primary-500 bg-primary-50 text-primary-600'
                          : 'border-gray-200 text-gray-600 hover:border-primary-500 hover:text-primary-500'}`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>

              <form onSubmit={applyPrice}>
                <h4 className="font-semibold text-gray-900 mb-3 text-sm">Khoảng giá (₫)</h4>
                <div className="flex items-center gap-2">
                  <MoneyInput placeholder="Từ" aria-label="Giá từ" value={priceInput.minPrice} min={0} suffix={null} label="Giá từ"
                    onValueChange={(value) => { setPriceInput((p) => ({ ...p, minPrice: value })); setPriceError(''); }}
                    wrapperClassName="flex-1 min-w-0" className="w-full border border-gray-200 rounded-lg px-2 py-2 text-sm" />
                  <span className="text-gray-400">-</span>
                  <MoneyInput placeholder="Đến" aria-label="Giá đến" value={priceInput.maxPrice} min={0} suffix={null} label="Giá đến"
                    onValueChange={(value) => { setPriceInput((p) => ({ ...p, maxPrice: value })); setPriceError(''); }}
                    wrapperClassName="flex-1 min-w-0" className="w-full border border-gray-200 rounded-lg px-2 py-2 text-sm" />
                </div>
                {priceError && <p className="text-xs text-red-600 mt-1">{priceError}</p>}
                <button type="submit" className="mt-3 w-full text-sm font-medium py-2 rounded-lg bg-pinky-100 text-primary-600 hover:bg-pinky-200">
                  Áp dụng
                </button>
              </form>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.allowCustomization === 'true'}
                  onChange={(event) => updateFilters({ allowCustomization: event.target.checked ? 'true' : '' })}
                  className="rounded text-primary-500 focus:ring-primary-500"
                />
                <span className="text-sm text-gray-600">Chỉ áo in/thêu theo yêu cầu</span>
              </label>
            </div>
          </div>
        </aside>

        <div className="flex-1 min-w-0">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Bộ Sưu Tập Áo Đôi Tình Yêu</h1>
              {result && <p className="text-sm text-gray-500 mt-1">{result.totalItems} sản phẩm</p>}
            </div>

            <div className="flex items-center gap-4">
              <select
                value={PRODUCT_SORTS.includes(filters.sort) ? filters.sort : DEFAULT_SORT}
                onChange={(event) => updateFilters({ sort: event.target.value === DEFAULT_SORT ? '' : event.target.value })}
                className="bg-white px-4 py-2 rounded-xl border border-gray-100 shadow-sm text-sm text-gray-600"
                aria-label="Sắp xếp"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>Sắp xếp: {option.label}</option>
                ))}
              </select>

              <div className="bg-white rounded-xl border border-gray-100 p-1 shadow-sm hidden sm:flex">
                <button
                  type="button"
                  aria-label="Dạng lưới"
                  className={`p-1.5 rounded-lg ${view === 'grid' ? 'bg-primary-50 text-primary-600' : 'text-gray-400 hover:text-gray-600'}`}
                  onClick={() => setView('grid')}
                >
                  <LayoutGrid className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="Dạng danh sách"
                  className={`p-1.5 rounded-lg ${view === 'list' ? 'bg-primary-50 text-primary-600' : 'text-gray-400 hover:text-gray-600'}`}
                  onClick={() => setView('list')}
                >
                  <List className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {activeChips.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-6">
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => removeChip(chip.key)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-pinky-50 border border-pinky-100 text-xs font-medium text-primary-600"
                >
                  {chip.label} <X className="w-3 h-3" />
                </button>
              ))}
            </div>
          )}

          {loading ? (
            <Loading text="Đang tải sản phẩm..." />
          ) : error ? (
            <ErrorState title="Không tải được sản phẩm" message={error} onRetry={loadProducts} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title="Không tìm thấy sản phẩm"
              description="Thử đổi từ khóa hoặc bỏ bớt bộ lọc nhé."
              actionText="Xem tất cả sản phẩm"
              actionLink="/products"
            />
          ) : (
            <div className={`grid gap-6 ${view === 'grid' ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
              {items.map((product) => (
                <ProductCard key={product.productId} product={product} />
              ))}
            </div>
          )}

          {!loading && !error && totalPages > 1 && (
            <div className="mt-12 flex justify-center items-center gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => updateFilters({ page: page - 1 }, { resetPage: false })}
                className="w-10 h-10 rounded-xl flex items-center justify-center bg-white border border-gray-200 text-gray-600 disabled:opacity-40"
                aria-label="Trang trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              {Array.from({ length: totalPages }, (_, index) => index).map((index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => updateFilters({ page: index || '' }, { resetPage: false })}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center font-medium transition-colors ${index === page
                    ? 'bg-primary-600 text-white shadow-soft'
                    : 'bg-white text-gray-600 border border-gray-200 hover:border-primary-500 hover:text-primary-500'}`}
                >
                  {index + 1}
                </button>
              ))}
              <button
                type="button"
                disabled={page >= totalPages - 1}
                onClick={() => updateFilters({ page: page + 1 }, { resetPage: false })}
                className="w-10 h-10 rounded-xl flex items-center justify-center bg-white border border-gray-200 text-gray-600 disabled:opacity-40"
                aria-label="Trang sau"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductList;
