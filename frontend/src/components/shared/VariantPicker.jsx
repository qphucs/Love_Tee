import { useMemo } from 'react';
import colorSwatch from '../../utils/colorSwatch';
import useColorCatalog from '../../hooks/useColorCatalog';
import { unitsLeft } from '../../utils/variantStock';

/**
 * Colour swatches and size buttons of a product (used by "Thêm vào giỏ" and by the cart line editor).
 * variants: variants of the product; color / variantId: the current choice; onColorChange(color) and
 * onVariantChange(variantId) report it. Sizes of the picked colour that are sold out are dimmed and cannot be picked.
 */
const VariantPicker = ({ variants, color, variantId, onColorChange, onVariantChange }) => {
  useColorCatalog(); // swatches use the colour codes of "Size & màu sắc"
  const colors = useMemo(() => [...new Set(variants.map((variant) => variant.color))], [variants]);
  const sizesOfColor = variants.filter((variant) => variant.color === color);

  return (
    <div className="space-y-5 text-sm">
      <div>
        <p className="font-medium text-gray-700 mb-2">Màu sắc: <span className="font-normal text-gray-600">{color}</span></p>
        <div className="flex flex-wrap gap-2">
          {colors.map((name) => (
            <button key={name} type="button" onClick={() => onColorChange(name)} title={name} aria-label={`Màu ${name}`}
              aria-pressed={color === name}
              className={`w-9 h-9 rounded-full border-2 transition-all keep-round ${color === name ? 'border-primary-500 scale-110' : 'border-gray-200'}`}
              style={{ backgroundColor: colorSwatch(name) }} />
          ))}
        </div>
      </div>
      <div>
        <p className="font-medium text-gray-700 mb-2">Kích cỡ</p>
        <div className="flex flex-wrap gap-2">
          {sizesOfColor.map((variant) => {
            const soldOut = unitsLeft(variant) <= 0;
            const active = variant.variantId === variantId;
            return (
              <button key={variant.variantId} type="button" disabled={soldOut} onClick={() => onVariantChange(variant.variantId)}
                aria-pressed={active}
                className={`min-w-11 px-3 py-2 border text-sm font-medium transition-colors ${active
                  ? 'bg-primary-600 text-white border-primary-600'
                  : soldOut ? 'bg-gray-50 text-gray-300 border-gray-100 line-through cursor-not-allowed'
                    : 'bg-white text-gray-700 border-gray-200 hover:border-primary-400'}`}>
                {variant.size}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default VariantPicker;
