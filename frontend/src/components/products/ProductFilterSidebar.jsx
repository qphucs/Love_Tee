import { useState } from 'react';
import { Filter, X, Check, RotateCcw, ChevronDown, ChevronUp } from 'lucide-react';
import { MoneyInput } from '../ui/NumberInput';
import { toCategoryTree } from '../../utils/categoryTree';
import {
  PRICE_PRESETS,
  DEFAULT_COLORS,
  SIZE_OPTIONS,
  findMatchingPricePreset,
} from '../../utils/productFilters';

/**
 * Filter sidebar for the product listing page.
 * Supports refining by category, price range (presets + custom inputs),
 * color palette swatches, sizes, and custom-embroidery flag.
 */
const ProductFilterSidebar = ({
  filters,
  categories = [],
  colors = [],
  priceInput,
  setPriceInput,
  priceError = '',
  setPriceError,
  onApplyPrice,
  onUpdateFilter,
  onClearFilters,
  activeCount = 0,
  className = '',
  onCloseMobile,
}) => {
  const [showAllCategories, setShowAllCategories] = useState(false);
  const colorList = colors.length > 0 ? colors : DEFAULT_COLORS;
  const tree = toCategoryTree(categories);
  const visibleCategories = showAllCategories ? tree : tree.slice(0, 8);
  const currentPricePreset = findMatchingPricePreset(filters.minPrice, filters.maxPrice);

  const handleSelectPreset = (preset) => {
    setPriceError?.('');
    if (preset.id === 'all') {
      setPriceInput({ minPrice: null, maxPrice: null });
      onUpdateFilter({ minPrice: '', maxPrice: '' });
    } else {
      setPriceInput({ minPrice: preset.min, maxPrice: preset.max });
      onUpdateFilter({
        minPrice: preset.min != null ? preset.min : '',
        maxPrice: preset.max != null ? preset.max : '',
      });
    }
  };

  const handleToggleColor = (colorName) => {
    const isSelected = filters.color && filters.color.toLowerCase() === colorName.toLowerCase();
    onUpdateFilter({ color: isSelected ? '' : colorName });
  };

  const handleToggleSize = (size) => {
    const isSelected = filters.size === size;
    onUpdateFilter({ size: isSelected ? '' : size });
  };

  return (
    <div className={`bg-white p-5 lg:p-6 rounded-2xl shadow-soft border border-gray-100 ${className}`}>
      {/* Sidebar Header */}
      <div className="flex items-center justify-between mb-6 pb-4 border-b border-gray-100">
        <div className="flex items-center gap-2 font-bold text-gray-900">
          <div className="w-8 h-8 rounded-lg bg-pinky-100 text-primary-600 flex items-center justify-center">
            <Filter className="w-4 h-4" />
          </div>
          <span>Bộ lọc tìm kiếm</span>
          {activeCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-primary-100 text-primary-700">
              {activeCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeCount > 0 && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center gap-1 text-xs text-primary-600 hover:text-primary-800 font-medium hover:underline transition-colors"
              title="Xóa tất cả các bộ lọc đang chọn"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Xóa lọc</span>
            </button>
          )}
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg text-gray-500 hover:bg-gray-100"
              aria-label="Đóng bộ lọc"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-6">
        {/* 1. Category Filter */}
        <div>
          <h4 className="font-semibold text-gray-900 mb-3 text-sm flex items-center justify-between">
            <span>Danh mục sản phẩm</span>
            {filters.categoryId && (
              <button
                type="button"
                onClick={() => onUpdateFilter({ categoryId: '' })}
                className="text-[11px] text-gray-400 hover:text-primary-600"
              >
                Đặt lại
              </button>
            )}
          </h4>
          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1 text-sm">
            <label className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-50 cursor-pointer transition-colors">
              <input
                type="radio"
                name="category"
                checked={!filters.categoryId}
                onChange={() => onUpdateFilter({ categoryId: '' })}
                className="text-primary-600 focus:ring-primary-500 rounded-full"
              />
              <span className={`text-sm ${!filters.categoryId ? 'font-semibold text-primary-600' : 'text-gray-600'}`}>
                Tất cả danh mục
              </span>
            </label>

            {visibleCategories.map((category) => {
              const isSelected = filters.categoryId === String(category.categoryId);
              return (
                <label
                  key={category.categoryId}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-50 cursor-pointer transition-colors ${
                    category.depth ? 'ml-4' : ''
                  }`}
                >
                  <input
                    type="radio"
                    name="category"
                    checked={isSelected}
                    onChange={() => onUpdateFilter({ categoryId: category.categoryId })}
                    className="text-primary-600 focus:ring-primary-500 rounded-full"
                  />
                  <span className={`text-sm ${isSelected ? 'font-semibold text-primary-600' : 'text-gray-600'}`}>
                    {category.categoryName}
                  </span>
                </label>
              );
            })}

            {tree.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllCategories((prev) => !prev)}
                className="flex items-center gap-1 text-xs text-primary-600 font-medium mt-2 px-2 py-1 hover:underline"
              >
                {showAllCategories ? (
                  <>Thu gọn <ChevronUp className="w-3.5 h-3.5" /></>
                ) : (
                  <>Xem thêm ({tree.length - 8}) <ChevronDown className="w-3.5 h-3.5" /></>
                )}
              </button>
            )}
          </div>
        </div>

        {/* 2. Price Range Filter (Presets & Custom) */}
        <div className="pt-4 border-t border-gray-100">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-semibold text-gray-900 text-sm">Khoảng giá</h4>
            {(filters.minPrice || filters.maxPrice) && (
              <button
                type="button"
                onClick={() => {
                  setPriceInput({ minPrice: null, maxPrice: null });
                  setPriceError?.('');
                  onUpdateFilter({ minPrice: '', maxPrice: '' });
                }}
                className="text-[11px] text-gray-400 hover:text-primary-600"
              >
                Đặt lại
              </button>
            )}
          </div>

          {/* Quick Presets */}
          <div className="flex flex-col gap-1.5 mb-4">
            {PRICE_PRESETS.map((preset) => {
              const active = currentPricePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`text-left text-xs px-3 py-2 rounded-lg transition-all flex items-center justify-between ${
                    active
                      ? 'bg-pinky-100 text-primary-700 font-bold border border-pinky-200 shadow-xs'
                      : 'text-gray-600 hover:bg-gray-50 border border-transparent'
                  }`}
                >
                  <span>{preset.label}</span>
                  {active && <Check className="w-3.5 h-3.5 text-primary-600" />}
                </button>
              );
            })}
          </div>

          {/* Custom Range Inputs */}
          <form onSubmit={onApplyPrice} className="space-y-2">
            <p className="text-[11px] font-medium text-gray-500 uppercase tracking-wider">Tự chọn mức giá (₫)</p>
            <div className="flex items-center gap-2">
              <MoneyInput
                placeholder="Từ ₫"
                aria-label="Giá tối thiểu"
                value={priceInput.minPrice}
                min={0}
                suffix={null}
                label="Giá từ"
                onValueChange={(val) => {
                  setPriceInput((prev) => ({ ...prev, minPrice: val }));
                  setPriceError?.('');
                }}
                wrapperClassName="flex-1 min-w-0"
                className="w-full border border-gray-200 rounded-lg px-2.5 py-2 text-xs focus:ring-1 focus:ring-primary-500"
              />
              <span className="text-gray-400 font-bold">-</span>
              <MoneyInput
                placeholder="Đến ₫"
                aria-label="Giá tối đa"
                value={priceInput.maxPrice}
                min={0}
                suffix={null}
                label="Giá đến"
                onValueChange={(val) => {
                  setPriceInput((prev) => ({ ...prev, maxPrice: val }));
                  setPriceError?.('');
                }}
                wrapperClassName="flex-1 min-w-0"
                className="w-full border border-gray-200 rounded-lg px-2.5 py-2 text-xs focus:ring-1 focus:ring-primary-500"
              />
            </div>
            {priceError && <p className="text-xs text-red-600 mt-1">{priceError}</p>}
            <button
              type="submit"
              className="w-full text-xs font-semibold py-2 rounded-lg bg-pinky-100 text-primary-600 hover:bg-pinky-200 transition-colors"
            >
              Áp dụng mức giá
            </button>
          </form>
        </div>

        {/* 3. Color Filter (Màu sắc) */}
        <div className="pt-4 border-t border-gray-100">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-semibold text-gray-900 text-sm">Màu sắc</h4>
            {filters.color && (
              <button
                type="button"
                onClick={() => onUpdateFilter({ color: '' })}
                className="text-[11px] text-gray-400 hover:text-primary-600"
              >
                Đặt lại
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {colorList.map((col) => {
              const colorName = col.name;
              const isSelected = filters.color && filters.color.toLowerCase() === colorName.toLowerCase();
              const hex = col.hexCode || '#CCCCCC';
              const isLight =
                hex.toLowerCase() === '#ffffff' ||
                hex.toLowerCase() === '#fff' ||
                hex.toLowerCase() === '#fef3c7' ||
                hex.toLowerCase() === '#fbcfe8';

              return (
                <button
                  key={colorName}
                  type="button"
                  onClick={() => handleToggleColor(colorName)}
                  className={`flex items-center gap-2 p-2 rounded-xl text-left transition-all border ${
                    isSelected
                      ? 'border-primary-500 bg-pinky-50/70 shadow-xs'
                      : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50/60'
                  }`}
                  title={`Lọc theo màu ${colorName}`}
                >
                  <span
                    className={`relative w-5 h-5 rounded-full flex-shrink-0 flex items-center justify-center ${
                      isLight ? 'border border-gray-300' : ''
                    }`}
                    style={{ backgroundColor: hex }}
                  >
                    {isSelected && (
                      <Check className={`w-3 h-3 ${isLight ? 'text-gray-900' : 'text-white'}`} strokeWidth={3} />
                    )}
                  </span>
                  <span
                    className={`text-xs truncate ${
                      isSelected ? 'font-bold text-primary-700' : 'font-medium text-gray-700'
                    }`}
                  >
                    {colorName}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Size Filter (Kích cỡ) */}
        <div className="pt-4 border-t border-gray-100">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-semibold text-gray-900 text-sm">Kích cỡ áo</h4>
            {filters.size && (
              <button
                type="button"
                onClick={() => onUpdateFilter({ size: '' })}
                className="text-[11px] text-gray-400 hover:text-primary-600"
              >
                Đặt lại
              </button>
            )}
          </div>
          <div className="grid grid-cols-4 gap-2">
            {SIZE_OPTIONS.map((size) => {
              const selected = filters.size === size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => handleToggleSize(size)}
                  className={`h-9 px-2 rounded-xl border text-xs font-semibold transition-all flex items-center justify-center ${
                    selected
                      ? 'border-primary-500 bg-primary-600 text-white shadow-xs'
                      : 'border-gray-200 text-gray-700 hover:border-primary-400 hover:text-primary-600 bg-white'
                  }`}
                  aria-pressed={selected}
                >
                  {size}
                </button>
              );
            })}
          </div>
        </div>

        {/* 5. Custom Apparel Feature Checkbox */}
        <div className="pt-4 border-t border-gray-100">
          <label className="flex items-start gap-2.5 cursor-pointer group">
            <input
              type="checkbox"
              checked={filters.allowCustomization === 'true'}
              onChange={(event) => onUpdateFilter({ allowCustomization: event.target.checked ? 'true' : '' })}
              className="mt-0.5 rounded text-primary-600 focus:ring-primary-500 border-gray-300"
            />
            <div className="text-xs">
              <span className="font-medium text-gray-800 group-hover:text-primary-600 transition-colors">
                Chỉ áo in/thêu theo yêu cầu
              </span>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Thiết kế ảnh couple, biệt danh, ngày kỷ niệm
              </p>
            </div>
          </label>
        </div>
      </div>
    </div>
  );
};

export default ProductFilterSidebar;
