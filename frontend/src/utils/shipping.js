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
export function calculateShippingFee(arg1, arg2 = 'ngoại tỉnh', arg3 = 0, arg4 = null) {
  // Support direct signature: calculateShippingFee(actualWeight, length, width, height) when arg2 is a number
  if (typeof arg2 === 'number') {
    const actualWeight = Number(arg1) || 0;
    const length = Number(arg2) || 0;
    const width = Number(arg3) || 0;
    const height = Number(arg4) || 0;

    let volumetricWeight = 0;
    if (length > 0 && width > 0 && height > 0) {
      volumetricWeight = (length * width * height) / 6000;
    }

    const chargeableWeight = Math.max(actualWeight, volumetricWeight);
    return chargeableWeight <= 1 ? 20000 : 30000;
  }

  const value = Math.max(0, Number(arg1) || 0);

  if (value >= FREESHIP_THRESHOLD) {
    return 0;
  }

  let actualWeight = 0;
  let length = 0;
  let width = 0;
  let height = 0;

  if (typeof arg3 === 'object' && arg3 !== null) {
    actualWeight = Number(arg3.weight || arg3.actualWeight || 0);
    length = Number(arg3.length || 0);
    width = Number(arg3.width || 0);
    height = Number(arg3.height || 0);
  } else {
    actualWeight = Number(arg3 || 0);
    if (arg4 && typeof arg4 === 'object') {
      length = Number(arg4.length || 0);
      width = Number(arg4.width || 0);
      height = Number(arg4.height || 0);
    }
  }

  if (typeof arg2 === 'object' && arg2 !== null) {
    if (!actualWeight) actualWeight = Number(arg2.weight || arg2.actualWeight || 0);
    if (!length) length = Number(arg2.length || 0);
    if (!width) width = Number(arg2.width || 0);
    if (!height) height = Number(arg2.height || 0);
  }

  // Volumetric weight formula: (length * width * height) / 6000
  let volumetricWeight = 0;
  if (length > 0 && width > 0 && height > 0) {
    volumetricWeight = (length * width * height) / 6000;
  }

  const chargeableWeight = Math.max(actualWeight, volumetricWeight);
  const baseFee = isInnerRegion(arg2) ? INNER_SHIPPING_FEE : OUTER_SHIPPING_FEE;

  // Add 10,000đ surcharge for each kg exceeding 1kg
  let weightSurcharge = 0;
  if (chargeableWeight > 1) {
    const extraKg = Math.ceil(chargeableWeight - 1);
    weightSurcharge = extraKg * 10000;
  }

  return baseFee + weightSurcharge;
}

export default calculateShippingFee;
