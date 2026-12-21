import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Percent, Settings2, X } from 'lucide-react';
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
/**
 * Campaigns of the product not ended yet (none for a new product). The admin can put the product into a running
 * or upcoming campaign, or take it out, right here (the campaign keeps its other products).
 */
const ProductCampaigns = ({ productId, base }) => {
  const [campaigns, setCampaigns] = useState(null);
  const [choices, setChoices] = useState([]);
  const [picked, setPicked] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!productId) return undefined;
    let cancelled = false;
    adminPromotionApi.ofProduct(productId).then((list) => { if (!cancelled) setCampaigns(list || []); })
      .catch(() => { if (!cancelled) setCampaigns([]); });
    Promise.all(['running', 'upcoming'].map((state) => adminPromotionApi.search({ state, size: 50 }, { silent: true })
      .then((page) => page?.items || []).catch(() => [])))
      .then(([running, upcoming]) => { if (!cancelled) setChoices([...running, ...upcoming].filter((item) => item.isActive && !item.readOnly)); });
    return () => { cancelled = true; };
  }, [productId, version]);
  const when = (value) => formatDateTime(value, { seconds: false });
  const inIds = new Set((campaigns || []).map((item) => item.promotionId));
  const options = choices.filter((item) => !inIds.has(item.promotionId));

  /** Saves the campaign with the same fields and its product list changed. */
  const changeProducts = async (promotionId, change, done) => {
    setBusy(true);
    setMessage('');
    try {
      const campaign = await adminPromotionApi.get(promotionId);
      const ids = change((campaign.products || []).map((item) => item.productId));
      if (ids.length === 0) throw new Error('Chương trình phải còn ít nhất một sản phẩm. Hãy tắt chương trình ở trang Quản lý chương trình.');
      await adminPromotionApi.update(promotionId, {
        name: campaign.name, discountPercent: campaign.discountPercent, startsAt: campaign.startsAt, endsAt: campaign.endsAt,
        productIds: ids,
      });
      setMessage(done);
      setPicked('');
      setVersion((value) => value + 1);
    } catch (err) {
      setMessage(err.message || 'Không lưu được');
    } finally {
      setBusy(false);
    }
  };
  const apply = () => picked && changeProducts(Number(picked), (ids) => [...new Set([...ids, productId])], 'Đã áp dụng chương trình cho sản phẩm');
  const takeOut = (campaign) => changeProducts(campaign.promotionId, (ids) => ids.filter((id) => id !== productId), `Đã gỡ khỏi ${campaign.name}`);

  return (
    <div className="rounded-xl border border-gray-100 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-700"><Percent className="h-4 w-4" /> Chương trình giảm giá</p>
        <Link to="/admin/promotions"
          className="inline-flex items-center gap-1 rounded-lg border border-primary-200 bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700 hover:bg-primary-100">
          <Settings2 className="h-3.5 w-3.5" /> Quản lý chương trình
        </Link>
      </div>
      {!productId ? (
        <p className="text-xs text-gray-500">Lưu sản phẩm trước, rồi thêm vào một chương trình giảm giá để giảm % giá bán.</p>
      ) : campaigns == null ? (
        <p className="text-xs text-gray-400">Đang tải…</p>
      ) : campaigns.length === 0 ? (
        <p className="text-xs text-gray-500">Chưa có chương trình giảm giá.</p>
      ) : (
        <ul className="space-y-1.5">
          {campaigns.map((campaign) => (
            <li key={campaign.promotionId} className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 text-sm">
              <span><strong className="text-primary-700">-{campaign.discountPercent}%</strong> {campaign.name}
                <span className="ml-1 text-xs text-gray-500">({campaign.stateLabel.toLowerCase()}, {when(campaign.startsAt)} → {when(campaign.endsAt)})</span></span>
              {!campaign.readOnly && (
                <button type="button" disabled={busy} onClick={() => takeOut(campaign)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"><X className="h-3 w-3" /> Gỡ</button>
              )}
              {base != null && campaign.state === 'running' && (
                <span className="text-xs tabular-nums text-gray-600">{formatCurrency(base)} → <strong>{formatCurrency(Math.round(base * (100 - campaign.discountPercent) / 100 / 1000) * 1000)}</strong></span>
              )}
            </li>
          ))}
        </ul>
      )}
      {productId && (
        <div className="flex flex-wrap gap-2 pt-1">
          <select value={picked} onChange={(event) => setPicked(event.target.value)} disabled={busy} aria-label="Chọn chương trình giảm giá"
            className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs">
            <option value="">{options.length ? 'Chọn chương trình để áp dụng…' : 'Không còn chương trình đang bật để chọn'}</option>
            {options.map((item) => (
              <option key={item.promotionId} value={item.promotionId}>
                -{item.discountPercent}% · {item.name} ({item.stateLabel.toLowerCase()}, {when(item.startsAt)} → {when(item.endsAt)})
              </option>
            ))}
          </select>
          <button type="button" onClick={apply} disabled={!picked || busy}
            className="rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">Áp dụng</button>
        </div>
      )}
      {message && <p className="text-xs text-gray-600" role="status">{message}</p>}
    </div>
  );
};

const ProductPricingFields = ({ info, errors, onChange, productId }) => {
  const base = info.priceBase;
  const pairOriginal = base != null ? base * 2 : null;

  return (
    <div className="space-y-3">
      {productId && <ProductCampaigns productId={productId} base={base} />}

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
