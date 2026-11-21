/**
 * Product filtering constants and helper utilities for LoveTee catalogue.
 */
import { formatNumber } from './numberFormat.js';

export const PRICE_PRESETS = [
  { id: 'all', label: 'Tất cả mức giá', min: null, max: null },
  { id: 'under-300', label: 'Dưới 300.000 ₫', min: null, max: 300000 },
  { id: '300-500', label: '300.000 ₫ - 500.000 ₫', min: 300000, max: 500000 },
  { id: '500-800', label: '500.000 ₫ - 800.000 ₫', min: 500000, max: 800000 },
  { id: 'above-800', label: 'Trên 800.000 ₫', min: 800000, max: null },
];

export const DEFAULT_COLORS = [
  { name: 'Trắng', hexCode: '#FFFFFF', border: true },
  { name: 'Đen', hexCode: '#111827', textWhite: true },
  { name: 'Hồng pastel', hexCode: '#FBCFE8' },
  { name: 'Đỏ đô', hexCode: '#BE123C', textWhite: true },
  { name: 'Xám tiêu', hexCode: '#9CA3AF' },
  { name: 'Xanh Navy', hexCode: '#1E3A8A', textWhite: true },
  { name: 'Be', hexCode: '#FEF3C7' },
];

export const SIZE_OPTIONS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free'];

/**
 * Checks if current minPrice & maxPrice match any known preset.
 */
export function findMatchingPricePreset(minPrice, maxPrice) {
  const min = minPrice ? Number(minPrice) : null;
  const max = maxPrice ? Number(maxPrice) : null;
  if (min === null && max === null) return 'all';
  const match = PRICE_PRESETS.find((p) => p.min === min && p.max === max);
  return match ? match.id : 'custom';
}

/**
 * Returns formatted human-readable label for a price range.
 */
export function formatPriceRangeLabel(minPrice, maxPrice) {
  const min = minPrice ? Number(minPrice) : null;
  const max = maxPrice ? Number(maxPrice) : null;
  if (min != null && max != null) {
    return `${formatNumber(min)} - ${formatNumber(max)} ₫`;
  }
  if (min != null) {
    return `Từ ${formatNumber(min)} ₫`;
  }
  if (max != null) {
    return `Đến ${formatNumber(max)} ₫`;
  }
  return '';
}

/**
 * Counts how many refinement filters are currently active (excluding pagination & sorting).
 */
export function countActiveFilters(filters) {
  let count = 0;
  if (filters.keyword) count += 1;
  if (filters.categoryId) count += 1;
  if (filters.minPrice || filters.maxPrice) count += 1;
  if (filters.color) count += 1;
  if (filters.size) count += 1;
  if (filters.allowCustomization === 'true') count += 1;
  return count;
}
