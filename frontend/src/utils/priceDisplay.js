// Price texts shared by the shop and the admin: original price struck through, sale price, "Giảm 20% · −50.000 ₫".
import formatCurrency from './formatCurrency.js';

const num = (value) => (value === null || value === undefined || value === '' ? null : Number(value));

/** Percentage off, rounded; 0 when there is no discount. */
export const percentOff = (original, price) => {
  const [o, p] = [num(original), num(price)];
  if (o === null || p === null || o <= 0 || p >= o) return 0;
  return Math.round(((o - p) / o) * 100);
};

/** Amount saved (never negative). */
export const amountOff = (original, price) => {
  const [o, p] = [num(original), num(price)];
  if (o === null || p === null || p >= o) return 0;
  return o - p;
};

/** true when price is a real discount on original. */
export const isDiscounted = (original, price) => amountOff(original, price) > 0;

/** "Giảm 20% · −50.000 ₫", or '' without a discount. */
export const discountText = (original, price) => (isDiscounted(original, price)
  ? `Giảm ${percentOff(original, price)}% · −${formatCurrency(amountOff(original, price))}`
  : '');

/** "-20%" badge text, or '' without a discount. */
export const discountBadge = (original, price) => (isDiscounted(original, price) ? `-${percentOff(original, price)}%` : '');

/**
 * Price of a pair of these two variants shown on the product page, with the same rule as the backend
 * (ProductPricing): pair sale price for two shirts at the shared price, the same percentage off (rounded to 1.000 ₫)
 * when a shirt has its own price, otherwise the two original prices. The cart shows the exact price from the server.
 */
export const pairPriceOf = (product, first, second) => {
  if (!product || !first || !second) return null;
  const pricing = product.pricing || {};
  const originalOf = (variant) => num(variant.originalPrice ?? variant.price) ?? 0;
  const original = originalOf(first) + originalOf(second);
  let price = original;
  const base = num(product.priceBase);
  const pairSale = num(pricing.pairSalePrice);
  if (pricing.pairSaleActive && pairSale && base) {
    const shared = (variant) => variant.priceOverride == null || Number(variant.priceOverride) <= 0;
    price = shared(first) && shared(second) ? pairSale : Math.round((original * pairSale) / (2 * base) / 1000) * 1000;
    if (price <= 0 || price > original) price = original;
  }
  return { original, price };
};

const pad = (value) => String(value).padStart(2, '0');

/** API LocalDateTime ("2026-11-28T10:00:00") -> value of <input type="datetime-local"> ("2026-11-28T10:00"). */
export const toInputDateTime = (value) => (value ? String(value).slice(0, 16) : '');

/** "dd/MM/yyyy HH:mm" of an API LocalDateTime (Vietnam time, no conversion). */
export const shortDateTime = (value) => {
  if (!value) return '';
  const [date, time = '00:00'] = String(value).split('T');
  const [year, month, day] = date.split('-');
  return `${pad(day)}/${pad(month)}/${year} ${time.slice(0, 5)}`;
};

/** "Từ 28/11/2026 10:00 đến 30/11/2026 23:59", "Đến ...", "Từ ..." or '' (no limit). */
export const windowText = (startsAt, endsAt) => {
  if (startsAt && endsAt) return `Từ ${shortDateTime(startsAt)} đến ${shortDateTime(endsAt)}`;
  if (endsAt) return `Đến ${shortDateTime(endsAt)}`;
  if (startsAt) return `Từ ${shortDateTime(startsAt)}`;
  return '';
};
