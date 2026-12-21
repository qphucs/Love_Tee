import { X } from 'lucide-react';
import { MoneyInput } from '../../../components/ui/NumberInput';
import formatCurrency from '../../../utils/formatCurrency';
import { amountOff, percentOff } from '../../../utils/priceDisplay';
import { inputClass } from './productFormOptions';

/**
 * Prices of the product form, after "Giá bán chung": the pair ("Mở bán áo cặp", "Giá giảm áo cặp"). The original pair
 * price is 2 x the shared price. Values live in `info` of the form; onChange(patch) merges them.
 */
const ProductPricingFields = ({ info, errors, onChange }) => {
  const base = info.priceBase;
  const pairOriginal = base != null ? base * 2 : null;

  return (
    <div className="space-y-3">

      <div className="rounded-xl border border-gray-100 p-3 space-y-2">
        <label className="flex items-center gap-3 text-sm font-medium text-gray-700">
          <input type="checkbox" checked={info.allowPair} className="rounded text-primary-500"
            onChange={(event) => onChange({ allowPair: event.target.checked })} />
          Mở bán áo cặp
        </label>
        {info.allowPair && (
          <>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pairPrice" className="text-sm font-medium text-gray-700">Giá giảm áo cặp (₫ / cặp)</label>
              {info.pairPrice != null && (
                <button type="button" onClick={() => onChange({ pairPrice: null, pairWindow: false, pairStartsAt: '', pairEndsAt: '' })}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50">
                  <X className="w-3.5 h-3.5" /> Xoá giá giảm
                </button>
              )}
            </div>
            <MoneyInput id="pairPrice" value={info.pairPrice} min={0} label="Giá giảm áo cặp" className={inputClass}
              placeholder={pairOriginal != null ? `Nhỏ hơn ${formatCurrency(pairOriginal)}` : 'Để trống = 2 × giá đơn'}
              error={errors?.pairPrice} onValueChange={(value) => onChange({ pairPrice: value })} />
            {info.pairPrice != null && pairOriginal != null && info.pairPrice < pairOriginal && (
              <p className="text-xs font-medium text-emerald-700">
                Rẻ hơn 2 áo giá gốc {formatCurrency(amountOff(pairOriginal, info.pairPrice))} (−{percentOff(pairOriginal, info.pairPrice)}%)
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ProductPricingFields;
