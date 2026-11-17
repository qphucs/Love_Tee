import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Filter, LayoutGrid, List, X, PackageSearch, SlidersHorizontal } from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';
import ProductFilterSidebar from '../components/products/ProductFilterSidebar';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import EmptyState from '../components/shared/EmptyState';
import Pagination from '../components/shared/Pagination';
import { getCategories, getProducts, getProductColors, PRODUCT_SORTS } from '../services/productApi';
import PageContainer from '../components/layout/PageContainer';
import {
  formatPriceRangeLabel,
  countActiveFilters,
} from '../utils/productFilters';

/** Products per page of the grid (?perPage=24); multiples of the 2 / 3 / 4 columns. */
const PAGE_SIZES = [12, 24, 48];
// values of API v2 (sort=field,direction); createdAt,desc is the default
const SORT_OPTIONS = [
  { value: 'createdAt,desc', label: 'Mới nhất' },
  { value: 'price,asc', label: 'Giá tăng dần' },
  { value: 'price,desc', label: 'Giá giảm dần' },
  { value: 'name,asc', label: 'Tên A-Z' },
];
const DEFAULT_SORT = SORT_OPTIONS[0].value;
// Filters kept in the URL so links like /products?keyword=hoodie work and survive reloads.
const FILTER_KEYS = [
  'keyword',
  'categoryId',
  'size',
  'color',
  'minPrice',
  'maxPrice',
  'allowCustomization',
  'sort',
  'page',
  'perPage',
];

const ProductList = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState('grid');
  const [categories, setCategories] = useState([]);
  const [colors, setColors] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // numbers (null = no limit); the URL keeps plain digits
  const [priceInput, setPriceInput] = useState(() => ({
    minPrice: searchParams.get('minPrice') ? Number(searchParams.get('minPrice')) : null,
    maxPrice: searchParams.get('maxPrice') ? Number(searchParams.get('maxPrice')) : null,
  }));
  const [priceError, setPriceError] = useState('');

  const filters = Object.fromEntries(FILTER_KEYS.map((key) => [key, searchParams.get(key) || '']));
  const page = Number(filters.page) || 0;
  const perPage = PAGE_SIZES.includes(Number(filters.perPage)) ? Number(filters.perPage) : PAGE_SIZES[0];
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
        color: params.color,
        minPrice: params.minPrice,
        maxPrice: params.maxPrice,
        allowCustomization: params.allowCustomization,
        // an old link (?sort=price_asc) falls back to the default instead of failing
        sort: PRODUCT_SORTS.includes(params.sort) ? params.sort : DEFAULT_SORT,
        page: Number(params.page) || 0,
        size: PAGE_SIZES.includes(Number(params.perPage)) ? Number(params.perPage) : PAGE_SIZES[0],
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
    getProductColors().then(setColors).catch(() => setColors([]));
  }, []);

  const applyPrice = (event) => {
    if (event?.preventDefault) event.preventDefault();
    if (priceInput.minPrice != null && priceInput.maxPrice != null && priceInput.minPrice > priceInput.maxPrice) {
      setPriceError('Giá "Từ" phải nhỏ hơn hoặc bằng giá "Đến"');
      return;
    }
    setPriceError('');
    updateFilters({ minPrice: priceInput.minPrice ?? '', maxPrice: priceInput.maxPrice ?? '' });
  };

  const clearFilters = () => {
    setPriceInput({ minPrice: null, maxPrice: null });
    setPriceError('');
    setSearchParams(new URLSearchParams());
  };

  const activeCategory = categories.find((category) => String(category.categoryId) === filters.categoryId);
  const activeChips = [
    filters.keyword && { key: 'keyword', label: `Từ khóa: ${filters.keyword}` },
    activeCategory && { key: 'categoryId', label: `Danh mục: ${activeCategory.categoryName}` },
    filters.color && { key: 'color', label: `Màu: ${filters.color}` },
    filters.size && { key: 'size', label: `Size: ${filters.size}` },
    filters.allowCustomization === 'true' && { key: 'allowCustomization', label: 'Áo custom' },
    (filters.minPrice || filters.maxPrice) && {
      key: 'price',
      label: `Giá: ${formatPriceRangeLabel(filters.minPrice, filters.maxPrice)}`,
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

  const activeCount = countActiveFilters(filters);
  const items = result?.items || [];
  const totalPages = result?.totalPages || 0;

  return (
    <PageContainer className="py-8">
      {/* Breadcrumb Navigation */}
      <nav className="text-sm text-gray-500 mb-6 flex items-center gap-2">
        <span>Trang chủ</span>
        <span className="text-gray-300">/</span>
        <span className="text-gray-900 font-medium">Bộ sưu tập áo đôi</span>
      </nav>

      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Desktop Filtering Sidebar */}
        <aside className="hidden lg:block w-72 flex-shrink-0 sticky top-24">
          <ProductFilterSidebar
            filters={filters}
            categories={categories}
            colors={colors}
            priceInput={priceInput}
            setPriceInput={setPriceInput}
            priceError={priceError}
            setPriceError={setPriceError}
            onApplyPrice={applyPrice}
            onUpdateFilter={updateFilters}
            onClearFilters={clearFilters}
            activeCount={activeCount}
          />
        </aside>

        {/* Mobile Filter Drawer Overlay */}
        {mobileFilterOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
              onClick={() => setMobileFilterOpen(false)}
            />
            <div className="relative ml-auto w-full max-w-xs sm:max-w-sm bg-white h-full overflow-y-auto p-4 shadow-2xl flex flex-col">
              <ProductFilterSidebar
                filters={filters}
                categories={categories}
                colors={colors}
                priceInput={priceInput}
                setPriceInput={setPriceInput}
                priceError={priceError}
                setPriceError={setPriceError}
                onApplyPrice={(e) => {
                  applyPrice(e);
                  setMobileFilterOpen(false);
                }}
                onUpdateFilter={updateFilters}
                onClearFilters={clearFilters}
                activeCount={activeCount}
                onCloseMobile={() => setMobileFilterOpen(false)}
              />
            </div>
          </div>
        )}

        {/* Product Catalogue Main Area */}
        <div className="flex-1 min-w-0 w-full">
          {/* Header Controls: Title, Mobile Filter Toggle, Sort & Grid/List view */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-soft">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Bộ Sưu Tập Áo Đôi Tình Yêu</h1>
              {result && (
                <p className="text-xs sm:text-sm text-gray-500 mt-1">
                  Hiển thị <span className="font-semibold text-gray-800">{result.totalItems}</span> sản phẩm phù hợp
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
              {/* Mobile Filter Button */}
              <button
                type="button"
                onClick={() => setMobileFilterOpen(true)}
                className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-pinky-50 border border-pinky-200 text-xs font-semibold text-primary-700 hover:bg-pinky-100 transition-colors"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Bộ lọc</span>
                {activeCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-primary-600 text-white text-[10px] flex items-center justify-center font-bold">
                    {activeCount}
                  </span>
                )}
              </button>

              <div className="flex items-center gap-3">
                <select
                  value={PRODUCT_SORTS.includes(filters.sort) ? filters.sort : DEFAULT_SORT}
                  onChange={(event) => updateFilters({ sort: event.target.value === DEFAULT_SORT ? '' : event.target.value })}
                  className="bg-white px-3 sm:px-4 py-2 rounded-xl border border-gray-200 shadow-xs text-xs sm:text-sm text-gray-700 focus:outline-none focus:ring-1 focus:ring-primary-500"
                  aria-label="Sắp xếp"
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      Sắp xếp: {option.label}
                    </option>
                  ))}
                </select>

                <div className="bg-gray-50 rounded-xl border border-gray-200 p-1 hidden sm:flex">
                  <button
                    type="button"
                    aria-label="Dạng lưới"
                    className={`p-1.5 rounded-lg transition-colors ${
                      view === 'grid' ? 'bg-white shadow-xs text-primary-600' : 'text-gray-400 hover:text-gray-600'
                    }`}
                    onClick={() => setView('grid')}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Dạng danh sách"
                    className={`p-1.5 rounded-lg transition-colors ${
                      view === 'list' ? 'bg-white shadow-xs text-primary-600' : 'text-gray-400 hover:text-gray-600'
                    }`}
                    onClick={() => setView('list')}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Active Filter Chips */}
          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mb-6 p-3 bg-pinky-50/50 rounded-xl border border-pinky-100">
              <span className="text-xs font-semibold text-gray-600 flex items-center gap-1.5 mr-1">
                <Filter className="w-3.5 h-3.5 text-primary-600" /> Đang lọc theo:
              </span>
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => removeChip(chip.key)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-pinky-200 text-xs font-medium text-primary-700 hover:bg-pinky-100 hover:border-pinky-300 shadow-2xs transition-all"
                  title="Nhấn để gỡ điều kiện này"
                >
                  <span>{chip.label}</span>
                  <X className="w-3 h-3 text-primary-500" />
                </button>
              ))}
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs text-primary-600 hover:text-primary-800 font-semibold underline ml-auto px-2"
              >
                Xóa tất cả
              </button>
            </div>
          )}

          {/* Product Cards Grid or State */}
          {loading ? (
            <Loading text="Đang tải danh sách sản phẩm..." />
          ) : error ? (
            <ErrorState title="Không tải được sản phẩm" message={error} onRetry={loadProducts} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title="Không tìm thấy sản phẩm phù hợp"
              description="Không có sản phẩm nào khớp với bộ lọc bạn đã chọn. Hãy thử nới lỏng khoảng giá hoặc chọn màu/kích cỡ khác nhé!"
              actionText="Xóa tất cả bộ lọc"
              onAction={clearFilters}
            />
          ) : (
            <div
              className={`grid gap-5 sm:gap-6 ${
                view === 'grid'
                  ? 'grid-cols-2 md:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4'
                  : 'grid-cols-1'
              }`}
            >
              {items.map((product) => (
                <ProductCard key={product.productId} product={product} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {!loading && !error && result && result.totalItems > 0 && (
            <Pagination
              page={page}
              size={perPage}
              totalItems={result.totalItems}
              totalPages={totalPages}
              sizes={PAGE_SIZES}
              onPageChange={(index) => updateFilters({ page: index || '' }, { resetPage: false })}
              onSizeChange={(value) => updateFilters({ perPage: value === PAGE_SIZES[0] ? '' : value })}
              className="mt-8 bg-white rounded-2xl border border-gray-100 p-4"
            />
          )}
        </div>
      </div>
    </PageContainer>
  );
};

export default ProductList;
