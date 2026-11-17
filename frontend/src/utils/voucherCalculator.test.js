import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateVoucherDiscount, rankVouchers } from './voucherCalculator.js';

test('calculateVoucherDiscount: percentage with cap', () => {
  const voucher = {
    code: 'SALE10',
    discountType: 'PERCENT',
    discountValue: 10,
    maxDiscountAmount: 50000,
    minInvoiceValue: 200000,
  };

  // Subtotal below minInvoiceValue -> 0
  assert.equal(calculateVoucherDiscount(voucher, 150000), 0);

  // 10% of 300,000 is 30,000 (below cap 50,000)
  assert.equal(calculateVoucherDiscount(voucher, 300000), 30000);

  // 10% of 800,000 is 80,000, capped at 50,000
  assert.equal(calculateVoucherDiscount(voucher, 800000), 50000);
});

test('calculateVoucherDiscount: fixed amount', () => {
  const voucher = {
    code: 'FIXED30',
    discountType: 'FIXED',
    discountValue: 30000,
    minInvoiceValue: 100000,
  };

  assert.equal(calculateVoucherDiscount(voucher, 50000), 0);
  assert.equal(calculateVoucherDiscount(voucher, 200000), 30000);
});

test('calculateVoucherDiscount: freeship', () => {
  const voucher = {
    code: 'FREESHIP',
    discountType: 'FREE_SHIPPING',
    discountValue: 30000,
    minInvoiceValue: 300000,
  };

  assert.equal(calculateVoucherDiscount(voucher, 400000, 25000), 25000);
  assert.equal(calculateVoucherDiscount(voucher, 400000, 35000), 30000);
});

test('rankVouchers: finds best discount amount as first recommended', () => {
  const vouchers = [
    { code: 'V20K', discountType: 'FIXED', discountValue: 20000, minInvoiceValue: 100000 },
    { code: 'V10PCT', discountType: 'PERCENT', discountValue: 10, maxDiscountAmount: 100000, minInvoiceValue: 200000 },
    { code: 'V500K_ONLY', discountType: 'FIXED', discountValue: 100000, minInvoiceValue: 500000 },
  ];

  // At subtotal 300,000:
  // - V20K gives 20,000
  // - V10PCT gives 30,000
  // - V500K_ONLY is ineligible
  const ranked = rankVouchers(vouchers, 300000);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].code, 'V10PCT');
  assert.equal(ranked[0].discountAmount, 30000);
});
