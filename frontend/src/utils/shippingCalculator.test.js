import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateShippingFee,
  isInnerRegion,
  FREESHIP_THRESHOLD,
  INNER_SHIPPING_FEE,
  OUTER_SHIPPING_FEE,
} from './shippingCalculator.js';

test('isInnerRegion identifies inner city regions correctly', () => {
  assert.equal(isInnerRegion('inner'), true);
  assert.equal(isInnerRegion('noi_tinh'), true);
  assert.equal(isInnerRegion('nội tỉnh'), true);
  assert.equal(isInnerRegion('TP. Hồ Chí Minh'), true);
  assert.equal(isInnerRegion('Thành phố Hồ Chí Minh'), true);
  assert.equal(isInnerRegion('TPHCM'), true);
  assert.equal(isInnerRegion({ provinceCode: '79' }), true);
  assert.equal(isInnerRegion({ provinceName: 'Thành phố Hồ Chí Minh' }), true);

  // Outer regions
  assert.equal(isInnerRegion('outer'), false);
  assert.equal(isInnerRegion('ngoai_tinh'), false);
  assert.equal(isInnerRegion('Hà Nội'), false);
  assert.equal(isInnerRegion('Đà Nẵng'), false);
  assert.equal(isInnerRegion(null), false);
  assert.equal(isInnerRegion(undefined), false);
});

test('calculateShippingFee: orders >= 350,000đ get free shipping (0đ)', () => {
  // Exactly 350,000đ
  assert.equal(calculateShippingFee(350000, 'inner'), 0);
  assert.equal(calculateShippingFee(350000, 'outer'), 0);
  assert.equal(calculateShippingFee(FREESHIP_THRESHOLD, 'Hà Nội'), 0);

  // Greater than 350,000đ
  assert.equal(calculateShippingFee(380000, 'outer'), 0);
  assert.equal(calculateShippingFee(500000, 'noi_tinh'), 0);
  assert.equal(calculateShippingFee(1200000, 'ngoai_tinh'), 0);
});

test('calculateShippingFee: orders < 350,000đ charge regional flat rate (inner: 20k, outer: 30k)', () => {
  // Inner region (20,000đ)
  assert.equal(calculateShippingFee(180000, 'inner'), INNER_SHIPPING_FEE);
  assert.equal(calculateShippingFee(340000, 'noi_tinh'), 20000);
  assert.equal(calculateShippingFee(0, 'Thành phố Hồ Chí Minh'), 20000);
  assert.equal(calculateShippingFee(349999, { provinceCode: '79' }), 20000);

  // Outer region / default (30,000đ)
  assert.equal(calculateShippingFee(180000, 'outer'), OUTER_SHIPPING_FEE);
  assert.equal(calculateShippingFee(340000, 'ngoai_tinh'), 30000);
  assert.equal(calculateShippingFee(250000, 'Hà Nội'), 30000);
  assert.equal(calculateShippingFee(349999, 'Đà Nẵng'), 30000);
  assert.equal(calculateShippingFee(100000), 30000);
});

test('calculateShippingFee: handles edge cases and string conversions', () => {
  assert.equal(calculateShippingFee('350000', 'outer'), 0);
  assert.equal(calculateShippingFee('200000', 'inner'), 20000);
  assert.equal(calculateShippingFee(-5000, 'outer'), 30000);
  assert.equal(calculateShippingFee(null, 'outer'), 30000);
  assert.equal(calculateShippingFee(undefined, 'inner'), 20000);
});
