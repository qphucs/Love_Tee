import colorSwatch from '../../utils/colorSwatch';

const sizeChip = (on) => `h-11 min-w-14 rounded-[12px] px-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 disabled:line-through ${on
  ? 'bg-ink text-white' : 'bg-fill text-warm-700 hover:bg-warm-100'}`;

/**
 * One shirt of a pair ("Áo 1" / "Áo 2"): its own colour and size among the variants on sale. A colour without stock
 * and a sold-out size cannot be chosen. onChange({ color, variantId }).
 */
const PairShirtPicker = ({ title, variants, color, variantId, onChange }) => {
  const colors = [...new Set(variants.map((variant) => variant.color))];
  const ofColor = variants.filter((variant) => variant.color === color);
  const selected = variants.find((variant) => variant.variantId === variantId);
  const inStock = (name) => variants.some((variant) => variant.color === name && variant.stockQuantity > 0);

  const pickColor = (name) => {
    const same = variants.filter((variant) => variant.color === name);
    const next = same.find((variant) => variant.stockQuantity > 0) || same[0];
    onChange({ color: name, variantId: next?.variantId ?? null });
  };

  return (
    <div className="flex flex-col gap-3 rounded-[14px] border border-warm-200 p-4">
      <p className="font-bold text-ink">{title}</p>
      <div>
        <p className="ds-label mb-2">Màu sắc · {color || 'chưa chọn'}</p>
        <div className="flex flex-wrap gap-3">
          {colors.map((name) => (
            <button key={name} type="button" title={name} aria-label={`${title} màu ${name}`} aria-pressed={name === color}
              disabled={!inStock(name)} onClick={() => pickColor(name)}
              className={`h-[30px] w-[30px] rounded-[10px] shadow-[inset_0_0_0_1px_rgba(17,17,17,.18)] disabled:cursor-not-allowed disabled:opacity-30 ${name === color ? 'ring-2 ring-btn ring-offset-2' : ''}`}
              style={{ backgroundColor: colorSwatch(name) }} />
          ))}
        </div>
      </div>
      <div>
        <p className="ds-label mb-2">Kích cỡ · {selected?.size || 'chưa chọn'}</p>
        <div className="flex flex-wrap gap-2">
          {ofColor.map((variant) => (
            <button key={variant.variantId} type="button" aria-pressed={variant.variantId === variantId}
              aria-label={`${title} size ${variant.size}${variant.stockQuantity <= 0 ? ', hết hàng' : ''}`}
              disabled={variant.stockQuantity <= 0} onClick={() => onChange({ color, variantId: variant.variantId })}
              className={sizeChip(variant.variantId === variantId)}>
              {variant.size}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default PairShirtPicker;
