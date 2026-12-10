import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Percent, X } from 'lucide-react';
import { MoneyInput } from '../../../components/ui/NumberInput';
import { adminPromotionApi } from '../../../services/adminApi';
import formatCurrency from '../../../utils/formatCurrency';
import { formatDateTime } from '../../../utils/formatDate';
import { amountOff, percentOff } from '../../../utils/priceDisplay';
import { inputClass } from './productFormOptions';

/**
 * Prices of the product form, after "Giá bán chung": the sale campaigns of the product (read only, set in "Chương trình
 * giảm giá") and the pair ("Mở bán áo cặp", "Giá giảm áo cặp") with an optional window. Original prices come from the shared price: the original pair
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

/** Campaigns of the product not ended yet (none for a new product). */
const ProductCampaigns = ({ productId, base }) => {
  const [campaigns, setCampaigns] = useState(null);
  useEffect(() => {
    if (!productId) return undefined;
    let cancelled = false;
    adminPromotionApi.ofProduct(productId).then((list) => { if (!cancelled) setCampaigns(list || []); })
      .catch(() => { if (!cancelled) setCampaigns([]); });
    return () => { cancelled = true; };
  }, [productId]);
  const when = (value) => formatDateTime(value, { seconds: false });
  return (
    <div className="rounded-xl border border-gray-100 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-700"><Percent className="h-4 w-4" /> Chương trình giảm giá</p>
        <Link to="/admin/promotions" className="text-xs font-medium text-primary-600 hover:underline">Quản lý chương trình</Link>
      </div>
      {!productId ? (
        <p className="text-xs text-gray-500">Lưu sản phẩm trước, rồi thêm vào một chương trình giảm giá để giảm % giá bán.</p>
      ) : campaigns == null ? (
        <p className="text-xs text-gray-400">Đang tải…</p>
      ) : campaigns.length === 0 ? (
        <p className="text-xs text-gray-500">Sản phẩm chưa thuộc chương trình nào: đang bán giá gốc.</p>
      ) : (
        <ul className="space-y-1.5">
          {campaigns.map((campaign) => (
            <li key={campaign.promotionId} className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 text-sm">
              <span><strong className="text-primary-700">-{campaign.discountPercent}%</strong> {campaign.name}
                <span className="ml-1 text-xs text-gray-500">({campaign.stateLabel.toLowerCase()}, {when(campaign.startsAt)} → {when(campaign.endsAt)})</span></span>
              {base != null && campaign.state === 'running' && (
                <span className="text-xs tabular-nums text-gray-600">{formatCurrency(base)} → <strong>{formatCurrency(Math.round(base * (100 - campaign.discountPercent) / 100 / 1000) * 1000)}</strong></span>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-gray-500">Giá sau chương trình là giá trước voucher. Biến thể có giá riêng giảm cùng %.</p>
    </div>
  );
};

const ProductPricingFields = ({ info, errors, onChange, productId }) => {
  const base = info.priceBase;
  const pairOriginal = base != null ? base * 2 : null;

  return (
    <div className="space-y-4">
      <ProductCampaigns productId={productId} base={base} />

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
                Rẻ hơn 2 áo giá gốc {formatCurrency(amountOff(pairOriginal, info.pairPrice))} (−{percentOff(pairOriginal, info.pairPrice)}%)
              </p>
            )}
            {info.pairPrice != null && (
              <WindowFields prefix="pair" enabled={info.pairWindow} startsAt={info.pairStartsAt} endsAt={info.pairEndsAt}
                errors={errors} onChange={onChange} />
            )}
            <p className="text-xs text-gray-500">1 cặp = 2 áo của sản phẩm này, mỗi áo khách tự chọn size và màu. Mua 4 áo = 2 cặp. Khi có chương trình giảm giá, cặp lấy mức rẻ hơn giữa giá này và giá cặp sau giảm %.</p>
          </>
        )}
      </div>
    </div>
  );
};

export default ProductPricingFields;
