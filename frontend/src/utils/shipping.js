export const FREESHIP_THRESHOLD = 350000;
export const INNER_SHIPPING_FEE = 20000;
export const OUTER_SHIPPING_FEE = 30000;

const INNER_KEYWORDS = ['ho chi minh', 'hcm', 'tp hcm', 'tphcm', 'sai gon'];

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isInnerRegion(address) {
  if (!address) return false;
  const haystacks = [
    address.provinceName,
    address.province,
    address.city,
    address.fullAddress,
    address.addressLine,
  ]
    .map(normalizeText)
    .filter(Boolean)
    .join(' ');
  if (!haystacks) return false;
  return INNER_KEYWORDS.some((kw) => haystacks.includes(kw));
}

export function calculateShippingFee(subtotal = 0, address = null) {
  const amount = Number(subtotal) || 0;
  if (amount <= 0 || amount >= FREESHIP_THRESHOLD) return 0;
  return isInnerRegion(address) ? INNER_SHIPPING_FEE : OUTER_SHIPPING_FEE;
}
