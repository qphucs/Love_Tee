import { AlertTriangle, X } from 'lucide-react';
import { MoneyInput } from '../../../components/ui/NumberInput';
import formatCurrency from '../../../utils/formatCurrency';
import { amountOff, discountText, percentOff } from '../../../utils/priceDisplay';
import { inputClass } from './productFormOptions';

/**
 * Prices of the product form, after "Giá bán chung": the single sale ("Giá giảm áo đơn") and the pair ("Mở bán áo
 * cặp", "Giá giảm áo cặp"), each with an optional window. Original prices come from the shared price: the original pair
 * is 2 x that price. Values live in `info` of the form; onChange(patch) merges them.
 */
const WindowFields = ({ prefix, enabled, startsAt, endsAt, errors, onChange, disabled }) => (
  <div className="space-y-2">
    <label className="flex items-center gap-2 text-xs text-gray-700">
      <input type="checkbox" checked={enabled} disabled={disabled} className="rounded text-primary-500"
        onChange={(event) => onChange({ [`${prefix}Window`]: event.target.checked })} />
      Có thời hạn (hết hạn tự về giá gốc)
    </label>
    {enabled && (
      <div className="grid grid-cols-1 gap-2">
        <label className="text-xs text-gray-600">Bắt đầu
          <input type="datetime-local" value={startsAt} disabled={disabled} className={`${inputClass} mt-1`}
            onChange={(event) => onChange({ [`${prefix}StartsAt`]: event.target.value })} />
        </label>
        <label className="text-xs text-gray-600">Kết thúc
          <input type="datetime-local" value={endsAt} min={startsAt || undefined} disabled={disabled} className={`${inputClass} mt-1`}
            onChange={(event) => onChange({ [`${prefix}EndsAt`]: event.target.value })} />
        </label>
        {errors?.[`${prefix}Window`] && <p className="text-xs text-red-600" role="alert">{errors[`${prefix}Window`]}</p>}
      </div>
    )}
  </div>
);

const ProductPricingFields = ({ info, errors, onChange }) => {
  const base = info.priceBase;
  const pairOriginal = base != null ? base * 2 : null;
  const sale = info.salePrice;
  // two singles at the sale price, compared with the pair price: the pair should stay the better deal
  const twoSingles = sale != null && sale > 0 ? sale * 2 : null;
  const pairNotCheaper = info.allowPair && info.pairPrice != null && twoSingles != null && info.pairPrice >= twoSingles;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-gray-100 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="salePrice" className="text-sm font-medium text-gray-700">Giá giảm áo đơn (₫)</label>
          {sale != null && (
            <button type="button" onClick={() => onChange({ salePrice: null, saleWindow: false, saleStartsAt: '', saleEndsAt: '' })}
              className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-red-600">
              <X className="w-3.5 h-3.5" /> Xoá giá giảm
            </button>
          )}
        </div>
        <MoneyInput id="salePrice" value={sale} min={0} label="Giá giảm áo đơn" className={inputClass}
          placeholder={base != null ? `Nhỏ hơn ${formatCurrency(base)}` : 'Để trống = không giảm'}
          error={errors?.salePrice} onValueChange={(value) => onChange({ salePrice: value })} />
        {sale != null && base != null && sale < base && (
          <p className="text-xs font-medium text-emerald-700">{discountText(base, sale)} so với giá bán {formatCurrency(base)}</p>
        )}
        {sale != null && (
          <WindowFields prefix="sale" enabled={info.saleWindow} startsAt={info.saleStartsAt} endsAt={info.saleEndsAt}
            errors={errors} onChange={onChange} />
        )}
        <p className="text-xs text-gray-500">Biến thể có giá riêng được giảm cùng % (làm tròn tới 1.000 ₫). Đây không phải voucher.</p>
      </div>

      <div className="rounded-xl border border-gray-100 p-3 space-y-2">
        <label className="flex items-center gap-3 text-sm font-medium text-gray-700">
          <input type="checkbox" checked={info.allowPair} className="rounded text-primary-500"
            onChange={(event) => onChange({ allowPair: event.target.checked })} />
          Mở bán áo cặp
        </label>
        {info.allowPair && (
          <>
            <p className="flex justify-between gap-3 rounded-lg bg-gray-50 px-3 py-2 text-sm">
              <span className="text-gray-600">Giá gốc cặp (2 × giá bán đơn)</span>
              <strong>{pairOriginal != null ? formatCurrency(pairOriginal) : '—'}</strong>
            </p>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pairPrice" className="text-sm font-medium text-gray-700">Giá giảm áo cặp (₫ / cặp)</label>
              {info.pairPrice != null && (
                <button type="button" onClick={() => onChange({ pairPrice: null, pairWindow: false, pairStartsAt: '', pairEndsAt: '' })}
                  className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-red-600">
                  <X className="w-3.5 h-3.5" /> Xoá giá giảm
                </button>
              )}
            </div>
            <MoneyInput id="pairPrice" value={info.pairPrice} min={0} label="Giá giảm áo cặp" className={inputClass}
              placeholder={pairOriginal != null ? `Nhỏ hơn ${formatCurrency(pairOriginal)}` : 'Để trống = 2 × giá đơn'}
              error={errors?.pairPrice} onValueChange={(value) => onChange({ pairPrice: value })} />
            {info.pairPrice != null && pairOriginal != null && info.pairPrice < pairOriginal && (
              <p className="text-xs font-medium text-emerald-700">
                Rẻ hơn mua 2 áo đơn {formatCurrency(amountOff(pairOriginal, info.pairPrice))} (−{percentOff(pairOriginal, info.pairPrice)}%)
              </p>
            )}
            {pairNotCheaper && (
              <p className="flex items-start gap-1.5 text-xs text-amber-700">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                Giá cặp không rẻ hơn 2 áo đơn đang giảm ({formatCurrency(twoSingles)}): khách mua 2 áo đơn sẽ lợi hơn.
              </p>
            )}
            {info.pairPrice != null && (
              <WindowFields prefix="pair" enabled={info.pairWindow} startsAt={info.pairStartsAt} endsAt={info.pairEndsAt}
                errors={errors} onChange={onChange} />
            )}
            <p className="text-xs text-gray-500">1 cặp = 2 áo của sản phẩm này, mỗi áo khách tự chọn size và màu. Mua 4 áo = 2 cặp.</p>
          </>
        )}
      </div>
    </div>
  );
};

export default ProductPricingFields;
