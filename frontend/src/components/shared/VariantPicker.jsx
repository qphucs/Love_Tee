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
    <div className="round-ui space-y-5 text-sm">
      <div>
        <p className="ds-label mb-2.5">Màu sắc · {color}</p>
        <div className="flex flex-wrap gap-3">
          {colors.map((name) => (
            <button key={name} type="button" onClick={() => onColorChange(name)} title={name} aria-label={`Màu ${name}`}
              aria-pressed={color === name}
              className={`h-[30px] w-[30px] rounded-[10px] shadow-[inset_0_0_0_1px_rgba(17,17,17,.18)] ${color === name ? 'ring-2 ring-btn ring-offset-2' : ''}`}
              style={{ backgroundColor: colorSwatch(name) }} />
          ))}
        </div>
      </div>
      <div>
        <p className="ds-label mb-2.5">Kích cỡ</p>
        <div className="flex flex-wrap gap-2">
          {sizesOfColor.map((variant) => {
            const soldOut = unitsLeft(variant) <= 0;
            const active = variant.variantId === variantId;
            return (
              <button key={variant.variantId} type="button" disabled={soldOut} onClick={() => onVariantChange(variant.variantId)}
                aria-pressed={active}
                className={`h-11 min-w-14 rounded-[12px] px-3 text-sm font-semibold transition-colors ${active
                  ? 'bg-ink text-white'
                  : soldOut ? 'bg-fill text-warm-700 opacity-40 line-through cursor-not-allowed'
                    : 'bg-fill text-warm-700 hover:bg-warm-100'}`}>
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
