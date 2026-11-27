import test from 'node:test';
import assert from 'node:assert/strict';
import { amountOff, discountBadge, discountText, isDiscounted, percentOff, shortDateTime, toInputDateTime, windowText } from './priceDisplay.js';

test('percentOff and amountOff of a discount', () => {
  assert.equal(percentOff(250000, 200000), 20);
  assert.equal(amountOff(250000, 200000), 50000);
  assert.equal(percentOff(500000, 450000), 10);
  assert.equal(percentOff(300000, 299000), 0);
});

test('no discount gives zero and empty texts', () => {
  assert.equal(percentOff(250000, 250000), 0);
  assert.equal(amountOff(250000, 260000), 0);
  assert.equal(isDiscounted(250000, null), false);
  assert.equal(discountText(250000, 250000), '');
  assert.equal(discountBadge(null, 100), '');
});

test('discountText and discountBadge', () => {
  assert.match(discountText(250000, 200000), /^Giảm 20% · −50\.000/);
  assert.equal(discountBadge(250000, 200000), '-20%');
});

test('date-time helpers keep the Vietnam wall clock', () => {
  assert.equal(toInputDateTime('2026-11-28T10:05:00'), '2026-11-28T10:05');
  assert.equal(toInputDateTime(null), '');
  assert.equal(shortDateTime('2026-11-28T10:05:00'), '28/11/2026 10:05');
  assert.equal(windowText('2026-11-28T10:00', '2026-11-30T23:59'), 'Từ 28/11/2026 10:00 đến 30/11/2026 23:59');
  assert.equal(windowText(null, '2026-11-30T23:59'), 'Đến 30/11/2026 23:59');
  assert.equal(windowText(null, null), '');
});
