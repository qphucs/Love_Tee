import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRICE_PRESETS,
  findMatchingPricePreset,
  formatPriceRangeLabel,
  countActiveFilters,
} from './productFilters.js';

test('PRICE_PRESETS has valid ranges', () => {
  assert.ok(PRICE_PRESETS.length >= 4);
  const under300 = PRICE_PRESETS.find((p) => p.id === 'under-300');
  assert.equal(under300.max, 300000);
  assert.equal(under300.min, null);
});

test('findMatchingPricePreset matches presets correctly', () => {
  assert.equal(findMatchingPricePreset(null, null), 'all');
  assert.equal(findMatchingPricePreset('', ''), 'all');
  assert.equal(findMatchingPricePreset(null, 300000), 'under-300');
  assert.equal(findMatchingPricePreset(300000, 500000), '300-500');
  assert.equal(findMatchingPricePreset(800000, null), 'above-800');
  assert.equal(findMatchingPricePreset(150000, 250000), 'custom');
});

test('formatPriceRangeLabel formats ranges correctly', () => {
  assert.equal(formatPriceRangeLabel(300000, 500000), '300.000 - 500.000 ₫');
  assert.equal(formatPriceRangeLabel(200000, null), 'Từ 200.000 ₫');
  assert.equal(formatPriceRangeLabel(null, 400000), 'Đến 400.000 ₫');
  assert.equal(formatPriceRangeLabel(null, null), '');
});

test('countActiveFilters accurately tallies applied criteria', () => {
  assert.equal(countActiveFilters({}), 0);
  assert.equal(
    countActiveFilters({
      categoryId: '2',
      color: 'Đen',
      size: 'L',
      minPrice: '300000',
    }),
    4
  );
  assert.equal(
    countActiveFilters({
      allowCustomization: 'true',
    }),
    1
  );
});
