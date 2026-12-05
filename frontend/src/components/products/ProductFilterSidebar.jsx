import { useState } from 'react';
import { X, ChevronDown, ChevronUp } from 'lucide-react';
import { MoneyInput } from '../ui/NumberInput';
import { toCategoryTree } from '../../utils/categoryTree';
import {
  PRICE_PRESETS,
  DEFAULT_COLORS,
  SIZE_OPTIONS,
  findMatchingPricePreset,
} from '../../utils/productFilters';

// Short chip labels of the price presets (Shop-Products.dc.html: "Dưới 300k", "300–500k"...)
const PRESET_LABELS = { all: 'Tất cả', 'under-300': 'Dưới 300k', '300-500': '300–500k', '500-800': '500–800k', 'above-800': 'Trên 800k' };

const Group = ({ title, children }) => (
  <div>
    <h3 className="ds-label mb-2.5">{title}</h3>
    {children}
  </div>
);

/**
 * Filter card of the product listing (Shop-Products.dc.html): category, price chips (+ own range), colours, sizes and
 * the "custom" flag. Every change goes to the URL through onUpdateFilter.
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
    onUpdateFilter({ size: filters.size === size ? '' : size });
  };

  const categoryRow = (label, selected, onClick, depth = 0) => (
    <button type="button" onClick={onClick} aria-pressed={selected}
      className={`flex h-8 max-md:h-10 w-full items-center gap-2.5 rounded-md text-left text-sm transition-colors hover:text-ink ${depth ? 'pl-4' : ''} ${selected ? 'font-semibold text-ink' : 'text-warm-700'}`}>
      <span className={`ds-swatch shrink-0 rounded-full ${selected ? 'bg-primary-600' : 'bg-white'}`} aria-hidden="true" />
      <span className="truncate">{label}</span>
    </button>
  );

  return (
    <div className={`flex flex-col gap-5 [&>*+*]:border-t [&>*+*]:border-warm-200 [&>*+*]:pt-5 ${className}`}>
      {(activeCount > 0 || onCloseMobile) && (
        <div className="-mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink">{activeCount > 0 ? `Đang lọc (${activeCount})` : 'Bộ lọc'}</span>
          <div className="flex items-center gap-1">
            {activeCount > 0 && (
              <button type="button" onClick={onClearFilters} className="h-8 px-2 rounded-md text-xs font-semibold text-btn hover:bg-primary-50">
                Xóa lọc
              </button>
            )}
            {onCloseMobile && (
              <button type="button" onClick={onCloseMobile} aria-label="Đóng bộ lọc"
                className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg text-warm-500 hover:bg-fill">
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>
      )}

      <Group title="Danh mục">
        {categoryRow('Tất cả danh mục', !filters.categoryId, () => onUpdateFilter({ categoryId: '' }))}
        {visibleCategories.map((category) => (
          <div key={category.categoryId}>
            {categoryRow(category.categoryName, filters.categoryId === String(category.categoryId),
              () => onUpdateFilter({ categoryId: category.categoryId }), category.depth)}
          </div>
        ))}
        {tree.length > 8 && (
          <button type="button" onClick={() => setShowAllCategories((prev) => !prev)}
            className="mt-1 inline-flex h-8 items-center gap-1 text-xs font-semibold text-btn">
            {showAllCategories
              ? <>Thu gọn <ChevronUp className="h-3.5 w-3.5" /></>
              : <>Xem thêm ({tree.length - 8}) <ChevronDown className="h-3.5 w-3.5" /></>}
          </button>
        )}
      </Group>

      <Group title="Khoảng giá">
        <div className="flex flex-wrap gap-2">
          {PRICE_PRESETS.map((preset) => {
            const active = currentPricePreset === preset.id;
            return (
              <button key={preset.id} type="button" onClick={() => handleSelectPreset(preset)} aria-pressed={active}
                className={`ds-chip h-[34px] ${active ? 'ds-chip-on' : ''}`}>
                {PRESET_LABELS[preset.id] || preset.label}
              </button>
            );
          })}
        </div>
        <form onSubmit={onApplyPrice} className="mt-3 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <MoneyInput placeholder="Từ ₫" aria-label="Giá tối thiểu" value={priceInput.minPrice} min={0} suffix={null} label="Giá từ"
              onValueChange={(val) => { setPriceInput((prev) => ({ ...prev, minPrice: val })); setPriceError?.(''); }}
              wrapperClassName="flex-1 min-w-0" className="ds-input h-10 text-[13px]" />
            <span className="text-warm-400">–</span>
            <MoneyInput placeholder="Đến ₫" aria-label="Giá tối đa" value={priceInput.maxPrice} min={0} suffix={null} label="Giá đến"
              onValueChange={(val) => { setPriceInput((prev) => ({ ...prev, maxPrice: val })); setPriceError?.(''); }}
              wrapperClassName="flex-1 min-w-0" className="ds-input h-10 text-[13px]" />
          </div>
          {priceError && <p className="text-xs text-btn">{priceError}</p>}
          <button type="submit" className="ds-btn ds-btn-s h-10 text-[13px]">Áp dụng mức giá</button>
        </form>
      </Group>

      <Group title="Màu sắc">
        {colorList.map((col) => {
          const colorName = col.name;
          const isSelected = Boolean(filters.color) && filters.color.toLowerCase() === colorName.toLowerCase();
          return (
            <button key={colorName} type="button" onClick={() => handleToggleColor(colorName)} aria-pressed={isSelected}
              title={`Lọc theo màu ${colorName}`}
              className={`flex h-8 max-md:h-10 w-full items-center gap-2.5 rounded-md text-left text-sm transition-colors hover:text-ink ${isSelected ? 'font-semibold text-ink' : 'text-warm-700'}`}>
              <span className={`ds-swatch shrink-0 ${isSelected ? 'ring-2 ring-primary-600 ring-offset-2' : ''}`}
                style={{ backgroundColor: col.hexCode || '#CCCCCC' }} aria-hidden="true" />
              <span className="truncate">{colorName}</span>
            </button>
          );
        })}
      </Group>

      <Group title="Kích cỡ">
        <div className="flex flex-wrap gap-1.5">
          {SIZE_OPTIONS.map((size) => {
            const selected = filters.size === size;
            return (
              <button key={size} type="button" onClick={() => handleToggleSize(size)} aria-pressed={selected}
                className={`ds-size ${selected ? 'ds-size-on' : ''}`}>
                {size}
              </button>
            );
          })}
        </div>
      </Group>

      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-warm-700">
        <input type="checkbox" checked={filters.allowCustomization === 'true'}
          onChange={(event) => onUpdateFilter({ allowCustomization: event.target.checked ? 'true' : '' })}
          className="mt-[3px] h-3.5 w-3.5 shrink-0 accent-primary-600" />
        <span>
          Chỉ áo có thể in / thêu theo yêu cầu
          <span className="ds-sub block">Thiết kế tên, ngày kỷ niệm</span>
        </span>
      </label>
    </div>
  );
};

export default ProductFilterSidebar;
