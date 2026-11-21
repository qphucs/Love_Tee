import colorSwatch from '../../utils/colorSwatch';

const chip = (on) => `inline-flex items-center justify-center min-w-11 h-11 px-3 rounded-lg border text-sm transition-colors disabled:opacity-40 disabled:line-through disabled:cursor-not-allowed ${on ? 'border-primary-600 bg-primary-50 text-primary-700 font-semibold' : 'border-gray-200 bg-white text-gray-700 hover:border-primary-300'}`;

/** One shirt of a pair: its own colour and size. What is sold out cannot be chosen. */
const PairShirtPicker = ({ title, variants = [], color, variantId, onChange }) => {
  const safeVariants = variants || [];
  const colors = [...new Set(safeVariants.map((variant) => variant.color))];
  const ofColor = safeVariants.filter((variant) => variant.color === color);
  const selected = safeVariants.find((variant) => variant.variantId === variantId);
  const inStock = (name) => safeVariants.some((variant) => variant.color === name && variant.stockQuantity > 0);

  const pickColor = (name) => {
    const same = safeVariants.filter((variant) => variant.color === name);
    const next = same.find((variant) => variant.stockQuantity > 0) || same[0];
    onChange({ color: name, variantId: next?.variantId ?? null });
  };

  return (
    <div className="border border-gray-200 rounded-xl p-3.5 space-y-3">
      <p className="font-bold text-gray-900">{title}</p>
      <div>
        <p className="text-xs text-gray-600 mb-1.5">Màu: <strong className="font-semibold">{color || 'chưa chọn'}</strong></p>
        <div className="flex flex-wrap gap-1.5">
          {colors.map((name) => (
            <button key={name} type="button" aria-label={`${title} màu ${name}`} aria-pressed={name === color} title={name} disabled={!inStock(name)}
              onClick={() => pickColor(name)} className={chip(name === color)}>
              <span className="w-[18px] h-[18px] rounded-full border border-gray-300 keep-round" style={{ backgroundColor: colorSwatch(name) }} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="text-xs text-gray-600 mb-1.5">Size: <strong className="font-semibold">{selected?.size || 'chưa chọn'}</strong></p>
        <div className="flex flex-wrap gap-1.5">
          {ofColor.map((variant) => (
            <button key={variant.variantId} type="button" aria-label={`${title} size ${variant.size}`} aria-pressed={variant.variantId === variantId}
              disabled={variant.stockQuantity <= 0} onClick={() => onChange({ color, variantId: variant.variantId })}
              className={chip(variant.variantId === variantId)}>{variant.size}</button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default PairShirtPicker;
