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
 * Calculates shipping fee based on order value, region, and weight/dimensions.
 * Applies volumetric shipping calculation: max(actualWeight, length * width * height / 6000).
 *
 * @param {number} orderValue - The total value / subtotal of the order
 * @param {string|object} [region='ngoại tỉnh'] - 'nội tỉnh' or 'ngoại tỉnh', or address object
 * @param {number|object} [weightOrOptions=0] - Actual weight in kg, or options object { weight, length, width, height }
 * @param {object} [dimensions=null] - Optional dimensions { length, width, height } in cm
 * @returns {number} 0 if orderValue >= 350000, otherwise base regional fee + weight surcharge
 */
export function calculateShippingFee(orderValue, region = 'ngoại tỉnh', weightOrOptions = 0, dimensions = null) {
  const value = Math.max(0, Number(orderValue) || 0);

  if (value >= FREESHIP_THRESHOLD) {
    return 0;
  }

  let actualWeight = 0;
  let length = 0;
  let width = 0;
  let height = 0;

  if (typeof weightOrOptions === 'object' && weightOrOptions !== null) {
    actualWeight = Number(weightOrOptions.weight || weightOrOptions.actualWeight || 0);
    length = Number(weightOrOptions.length || 0);
    width = Number(weightOrOptions.width || 0);
    height = Number(weightOrOptions.height || 0);
  } else {
    actualWeight = Number(weightOrOptions || 0);
    if (dimensions && typeof dimensions === 'object') {
      length = Number(dimensions.length || 0);
      width = Number(dimensions.width || 0);
      height = Number(dimensions.height || 0);
    }
  }

  if (typeof region === 'object' && region !== null) {
    if (!actualWeight) actualWeight = Number(region.weight || region.actualWeight || 0);
    if (!length) length = Number(region.length || 0);
    if (!width) width = Number(region.width || 0);
    if (!height) height = Number(region.height || 0);
  }

  // Volumetric weight formula: (length * width * height) / 6000
  let volumetricWeight = 0;
  if (length > 0 && width > 0 && height > 0) {
    volumetricWeight = (length * width * height) / 6000;
  }

  const chargeableWeight = Math.max(actualWeight, volumetricWeight);
  const baseFee = isInnerRegion(region) ? INNER_SHIPPING_FEE : OUTER_SHIPPING_FEE;

  // Add 10,000đ surcharge for each kg exceeding 1kg
  let weightSurcharge = 0;
  if (chargeableWeight > 1) {
    const extraKg = Math.ceil(chargeableWeight - 1);
    weightSurcharge = extraKg * 10000;
  }

  return baseFee + weightSurcharge;
}

export default calculateShippingFee;
