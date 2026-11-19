/**
 * Shipping fee calculation helper
 *
 * Formula:
 * - Returns 0 if orderValue >= 350,000đ (Ngưỡng Freeship)
 * - Otherwise flat rate by region:
 *   - 20,000đ for 'nội tỉnh'
 *   - 30,000đ for 'ngoại tỉnh'
 */

export const FREESHIP_THRESHOLD = 350000;
export const INNER_SHIPPING_FEE = 20000;
export const OUTER_SHIPPING_FEE = 30000;

/**
 * Checks if a given region string/identifier is 'nội tỉnh'.
 *
 * @param {string|object} region
 * @returns {boolean}
 */
export function isInnerRegion(region) {
  if (!region) return false;

  let text = '';
  if (typeof region === 'object' && region !== null) {
    if (region.provinceCode === '79' || region.provinceCode === 79) return true;
    text = `${region.region || ''} ${region.provinceName || ''} ${region.fullAddress || ''}`;
  } else {
    text = String(region);
  }

  const normalized = text.trim().toLowerCase();
  return (
    normalized === 'nội tỉnh' ||
    normalized === 'noi_tinh' ||
    normalized === 'noitinh' ||
    normalized === 'inner' ||
    normalized === 'local' ||
    normalized === '79' ||
    normalized.includes('nội tỉnh') ||
    normalized.includes('nội thành') ||
    normalized.includes('hồ chí minh') ||
    normalized.includes('tp.hcm') ||
    normalized.includes('tphcm') ||
    normalized === 'hcm' ||
    normalized === 'sg' ||
    normalized.includes('sài gòn')
  );
}

/**
 * Calculates shipping fee based on order value and region.
 *
 * @param {number} orderValue - The total value / subtotal of the order
 * @param {string|object} [region='ngoại tỉnh'] - 'nội tỉnh' (20,000đ) or 'ngoại tỉnh' (30,000đ)
 * @returns {number} 0 if orderValue >= 350000, 20000 for 'nội tỉnh', 30000 for 'ngoại tỉnh'
 */
export function calculateShippingFee(orderValue, region = 'ngoại tỉnh') {
  const value = Math.max(0, Number(orderValue) || 0);

  if (value >= FREESHIP_THRESHOLD) {
    return 0;
  }

  return isInnerRegion(region) ? INNER_SHIPPING_FEE : OUTER_SHIPPING_FEE;
}

export default calculateShippingFee;
