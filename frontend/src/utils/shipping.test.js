import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateShippingFee, isInnerRegion, FREESHIP_THRESHOLD } from './shipping.js';

test('shipping.js: calculateShippingFee returns 0 if orderValue >= 350000', () => {
  assert.equal(calculateShippingFee(350000, 'nội tỉnh'), 0);
  assert.equal(calculateShippingFee(350000, 'ngoại tỉnh'), 0);
  assert.equal(calculateShippingFee(500000, 'ngoại tỉnh'), 0);
  assert.equal(calculateShippingFee(1000000, 'nội tỉnh'), 0);
});

test('shipping.js: calculateShippingFee returns flat rate when orderValue < 350000', () => {
  // 20000 for 'nội tỉnh'
  assert.equal(calculateShippingFee(200000, 'nội tỉnh'), 20000);
  assert.equal(calculateShippingFee(349000, 'nội tỉnh'), 20000);
  assert.equal(calculateShippingFee(0, 'nội tỉnh'), 20000);

  // 30000 for 'ngoại tỉnh' / other
  assert.equal(calculateShippingFee(200000, 'ngoại tỉnh'), 30000);
  assert.equal(calculateShippingFee(349000, 'ngoại tỉnh'), 30000);
  assert.equal(calculateShippingFee(100000), 30000);
});

test('shipping.js: isInnerRegion recognizes nội tỉnh variations', () => {
  assert.equal(isInnerRegion('nội tỉnh'), true);
  assert.equal(isInnerRegion('noi_tinh'), true);
  assert.equal(isInnerRegion('Thành phố Hồ Chí Minh'), true);
  assert.equal(isInnerRegion('ngoại tỉnh'), false);
  assert.equal(isInnerRegion('Hà Nội'), false);
});
