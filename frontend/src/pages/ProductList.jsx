import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { X, PackageSearch, SlidersHorizontal } from 'lucide-react';
import PageHero from '../components/layout/PageHero';
import ProductCard from '../components/ui/ProductCard';
import ProductFilterSidebar from '../components/products/ProductFilterSidebar';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import EmptyState from '../components/shared/EmptyState';
import { getCategories, getProducts, getProductColors, PRODUCT_SORTS } from '../services/productApi';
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
  'collection',
  'sort',
  'page',
  'perPage',
];

const ProductList = () => {
  const [searchParams, setSearchParams] = useSearchParams();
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
  // collection: "Áo đơn" (every product, price of one shirt) or "Áo cặp" (products sold as a pair, price per pair)
  const isPair = filters.collection === 'pair';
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
        collection: params.collection === 'pair' ? 'pair' : undefined,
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
    // the collection (Áo đơn / Áo cặp) is not a filter: clearing keeps it
    setSearchParams(isPair ? new URLSearchParams({ collection: 'pair' }) : new URLSearchParams());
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

  const goToPage = (index) => updateFilters({ page: index || '' }, { resetPage: false });
  const firstShown = result?.totalItems ? page * perPage + 1 : 0;
  const lastShown = result ? Math.min((page + 1) * perPage, result.totalItems) : 0;
  // page chips: all of them up to 7, otherwise the first, the last and the neighbours of the current one
  const pageChips = totalPages <= 7
    ? Array.from({ length: totalPages }, (_, index) => index)
    : [...new Set([0, page - 1, page, page + 1, totalPages - 1])].filter((index) => index >= 0 && index < totalPages).sort((a, b) => a - b);

  const sidebarProps = {
    filters, categories, colors, priceInput, setPriceInput, priceError, setPriceError,
    onUpdateFilter: updateFilters, onClearFilters: clearFilters, activeCount,
  };

  return (
    <div className="w-full">
      <PageHero
        eyebrow={isPair ? 'Mua 2 áo giá cặp' : 'Giá từng áo'}
        title={isPair ? 'Bộ sưu tập áo cặp' : 'Bộ sưu tập áo đơn'}
        description={isPair ? 'Giá tính theo cặp 2 áo, mỗi áo tự chọn size và màu.' : 'Áo đôi, hoodie, áo khoác và phụ kiện cho hai người.'}
      >
        <div className="flex rounded-full border border-cream/30 p-1" role="tablist" aria-label="Bộ sưu tập">
          {[{ key: 'single', label: 'Áo đơn' }, { key: 'pair', label: 'Áo cặp' }].map((tab) => {
            const active = (tab.key === 'pair') === isPair;
            return (
              <button key={tab.key} type="button" role="tab" aria-selected={active}
                onClick={() => updateFilters({ collection: tab.key === 'pair' ? 'pair' : '' })}
                className={`h-9 rounded-full px-5 text-[12px] font-semibold uppercase tracking-[0.12em] transition-colors ${active ? 'bg-cream text-primary-700' : 'text-cream/75 hover:text-cream'}`}>
                {tab.label}
              </button>
            );
          })}
        </div>
      </PageHero>

    <div className="container-page grid items-start gap-10 py-10 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="sticky top-24 hidden lg:block">
        <ProductFilterSidebar {...sidebarProps} onApplyPrice={applyPrice} />
      </aside>

      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="animate-fade-in fixed inset-0 bg-black/40" onClick={() => setMobileFilterOpen(false)} />
          <div className="relative ml-auto h-full w-full max-w-xs overflow-y-auto bg-page p-5 sm:max-w-sm">
            <ProductFilterSidebar {...sidebarProps}
              onApplyPrice={(event) => { applyPrice(event); setMobileFilterOpen(false); }}
              onCloseMobile={() => setMobileFilterOpen(false)} />
          </div>
        </div>
      )}

      <main className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-col gap-3 border-b border-warm-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-warm-500">
            {result ? `${result.totalItems} sản phẩm` : 'Đang tải...'}
          </p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setMobileFilterOpen(true)} className="ds-chip h-10 gap-1.5 px-4 lg:hidden">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Bộ lọc{activeCount > 0 && ` (${activeCount})`}
            </button>
            <select
              value={PRODUCT_SORTS.includes(filters.sort) ? filters.sort : DEFAULT_SORT}
              onChange={(event) => updateFilters({ sort: event.target.value === DEFAULT_SORT ? '' : event.target.value })}
              className="ds-chip h-10 cursor-pointer appearance-none px-4 focus:outline-none focus:ring-2 focus:ring-primary-200"
              aria-label="Sắp xếp"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>Sắp xếp: {option.label} ▾</option>
              ))}
            </select>
          </div>
        </div>

        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {activeChips.map((chip) => (
              <button key={chip.key} type="button" onClick={() => removeChip(chip.key)} title="Nhấn để gỡ điều kiện này"
                className="ds-chip h-[34px] gap-1.5">
                {chip.label} <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ))}
            <button type="button" onClick={clearFilters} className="link-more ml-1 text-primary-600 hover:text-primary-700">Xóa tất cả</button>
          </div>
        )}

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
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:gap-x-6">
            {items.map((product) => <ProductCard key={product.productId} product={product} collection={isPair ? 'pair' : 'single'} />)}
          </div>
        )}

        {!loading && !error && result && result.totalItems > 0 && (
          <nav aria-label="Phân trang" className="flex flex-col gap-3 border-t border-warm-200 pt-5 text-[13px] text-warm-500 sm:flex-row sm:items-center sm:justify-between">
            <span>Hiển thị {firstShown}–{lastShown} trong {result.totalItems} sản phẩm</span>
            {totalPages > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {page > 0 && <button type="button" onClick={() => goToPage(page - 1)} className="ds-chip h-[34px]">Trước</button>}
                {pageChips.map((index, position) => (
                  <span key={index} className="flex items-center gap-1.5">
                    {position > 0 && index - pageChips[position - 1] > 1 && <span aria-hidden="true">…</span>}
                    <button type="button" onClick={() => goToPage(index)} aria-current={index === page ? 'page' : undefined}
                      className={`ds-chip h-[34px] min-w-[34px] px-3 ${index === page ? 'ds-chip-on' : ''}`}>
                      {index + 1}
                    </button>
                  </span>
                ))}
                {page < totalPages - 1 && <button type="button" onClick={() => goToPage(page + 1)} className="ds-chip h-[34px]">Sau</button>}
              </div>
            )}
          </nav>
        )}
      </main>
    </div>
    </div>
  );
};

export default ProductList;
