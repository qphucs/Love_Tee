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

test('shipping.js: calculateShippingFee applies volumetric weight calculation (max of actual weight or L*W*H/6000)', () => {
  // 30 x 20 x 10 cm = 6000 / 6000 = 1.0 kg volumetric weight. Actual weight 0.6 kg -> chargeable = 1.0 kg -> base fee (outer 30000)
  assert.equal(calculateShippingFee(200000, 'ngoại tỉnh', { weight: 0.6, length: 30, width: 20, height: 10 }), 30000);

  // 40 x 30 x 20 cm = 24000 / 6000 = 4.0 kg volumetric weight. Actual weight 1.0 kg -> chargeable = 4.0 kg -> base fee (20000) + 3 extra kg * 10000 = 50000
  assert.equal(calculateShippingFee(200000, 'nội tỉnh', 1.0, { length: 40, width: 30, height: 20 }), 50000);
});

test('shipping.js: calculateShippingFee(actualWeight, length, width, height) direct signature', () => {
  // actualWeight 0.6kg, dimensions 30x20x10 -> vol weight 1.0kg -> max = 1.0kg (<= 1kg -> 20000)
  assert.equal(calculateShippingFee(0.6, 30, 20, 10), 20000);

  // actualWeight 1.5kg, dimensions 20x20x20 (8000/6000 = 1.33kg) -> max = 1.5kg (> 1kg -> 30000)
  assert.equal(calculateShippingFee(1.5, 20, 20, 20), 30000);
});

