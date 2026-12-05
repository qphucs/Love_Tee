import { useState } from 'react';
import { Link } from 'react-router-dom';
import { assetUrl } from '../../services/apiClient';
import { Heart, ImageOff } from 'lucide-react';
import formatCurrency from '../../utils/formatCurrency';
import colorSwatch from '../../utils/colorSwatch';
import useColorCatalog from '../../hooks/useColorCatalog';
import { discountBadge } from '../../utils/priceDisplay';

const NEW_DAYS = 30;
const WISHLIST_KEY = 'lovetee:wishlist';

const readWishlist = () => {
  try { return JSON.parse(localStorage.getItem(WISHLIST_KEY)) || []; } catch { return []; }
};

/** Heart of the card: remembered in this browser only (there is no wishlist on the server). */
const useWished = (productId) => {
  const [wished, setWished] = useState(() => readWishlist().includes(productId));
  const toggle = () => {
    const list = readWishlist().filter((id) => id !== productId);
    if (!wished) list.push(productId);
    try { localStorage.setItem(WISHLIST_KEY, JSON.stringify(list)); } catch { /* private mode */ }
    setWished(!wished);
  };
  return [wished, toggle];
};

/** Badge of the picture: sold out, new (created in the last 30 days) or customizable. */
const badgeOf = (product, outOfStock) => {
  if (outOfStock) return { text: 'Hết hàng', className: 'bg-ink' };
  const created = product.createdAt ? new Date(product.createdAt).getTime() : NaN;
  if (Number.isFinite(created) && Date.now() - created < NEW_DAYS * 86400000) return { text: 'Mới', className: 'bg-primary-600' };
  if (product.allowCustomization) return { text: 'Custom được', className: 'bg-ink' };
  return null;
};

/**
 * Prices shown on the card: one shirt (sale applied, range over the variants) or, in the pair collection, the
 * cheapest pair. original = struck through when the shown price is lower.
 */
const cardPrices = (product, collection) => {
  const pricing = product.pricing || {};
  if (collection === 'pair' && pricing.allowPair && pricing.pairPrice != null) {
    return { min: pricing.pairPrice, max: null, original: pricing.pairOriginalPrice, suffix: ' / cặp' };
  }
  const min = product.minPrice ?? product.priceBase;
  const max = product.maxPrice != null && Number(product.maxPrice) !== Number(min) ? product.maxPrice : null;
  return { min, max, original: pricing.saleActive ? pricing.originalMinPrice : null, suffix: '' };
};

/**
 * Card for one item of GET /products (ProductSummaryResponse), as in the shop design: picture with badge and heart,
 * name, price (original struck through when on sale) and colour dots. collection = 'pair' shows the price of a pair
 * and links to the pair purchase. Safe with missing fields.
 */
const ProductCard = ({ product, collection }) => {
  useColorCatalog(); // swatches use the colour codes of "Size & màu sắc"
  const [wished, toggleWished] = useWished(product?.productId);
  if (!product) return null;
  const colors = product.colors || [];
  const outOfStock = Number(product.totalStock) <= 0;
  const prices = cardPrices(product, collection);
  const discount = discountBadge(prices.original, prices.min);
  const detailPath = `/products/${product.productId}${collection === 'pair' ? '?mode=pair' : ''}`;
  const badge = badgeOf(product, outOfStock);

  return (
    <article className="group relative flex h-full flex-col">
      <div className="relative">
        <Link to={detailPath} className="block aspect-[4/5] overflow-hidden rounded-lg bg-warm-100" tabIndex={-1} aria-hidden="true">
          {product.thumbnailUrl ? (
            <img src={assetUrl(product.thumbnailUrl)} alt="" loading="lazy" className="h-full w-full object-cover transition-opacity duration-200 group-hover:opacity-90" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-warm-300">
              <ImageOff className="h-10 w-10" />
            </span>
          )}
        </Link>
        <span className="absolute left-3 top-3 flex flex-col items-start gap-1">
          {badge && <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-white ${badge.className}`}>{badge.text}</span>}
          {discount && !outOfStock && <span className="rounded-full bg-price px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-white">{discount}</span>}
          {collection === 'pair' && <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-ink">Áo cặp</span>}
        </span>
        <button type="button" onClick={toggleWished} aria-pressed={wished} aria-label={wished ? 'Bỏ yêu thích' : 'Yêu thích'}
          className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-ink transition-colors hover:text-primary-600">
          <Heart className={`h-4 w-4 ${wished ? 'fill-btn text-btn' : ''}`} aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 pt-3">
        <h3 className="text-sm font-medium leading-snug text-ink line-clamp-2">
          <Link to={detailPath} className="transition-colors hover:text-primary-600">{product.productName}</Link>
        </h3>
        <div className="mt-auto flex items-center justify-between gap-2">
          <span className="flex flex-col">
            {discount && (
              <span className="text-xs text-warm-400 line-through tabular-nums">{formatCurrency(prices.original)}</span>
            )}
            <span className="text-[15px] font-semibold text-price tabular-nums">
              {formatCurrency(prices.min)}
              {prices.max != null && ` – ${formatCurrency(prices.max)}`}
              {prices.suffix && <span className="text-xs font-semibold">{prices.suffix}</span>}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {colors.slice(0, 4).map((color) => (
              <span key={color} title={color} className="inline-block h-3 w-3 rounded-full shadow-[inset_0_0_0_1px_rgba(58,42,36,.2)]"
                style={{ backgroundColor: colorSwatch(color) }} />
            ))}
          </span>
        </div>
      </div>
    </article>
  );
};

export default ProductCard;
