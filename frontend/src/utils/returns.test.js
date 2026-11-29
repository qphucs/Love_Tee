import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOnlineRemainingToPay,
  computeLineReturnUnitValue,
  computeReturnSummary,
  validateOnlineReturnRequest,
  validatePosReturnState,
} from './returns.js';

describe('computeOnlineRemainingToPay', () => {
  it('computes grandTotal minus walletAmount when bank transfer is pending', () => {
    assert.equal(computeOnlineRemainingToPay({
      paymentMethod: 'bank_transfer',
      invoiceStatus: 'pending',
      paymentStatus: 'unpaid',
      awaitingTransfer: true,
      grandTotal: 499000,
      walletAmount: 100000,
    }), 399000);
  });

  it('returns 0 once paid or cancelled or COD', () => {
    assert.equal(computeOnlineRemainingToPay({
      paymentMethod: 'bank_transfer',
      invoiceStatus: 'confirmed',
      paymentStatus: 'paid',
      awaitingTransfer: false,
      grandTotal: 499000,
      walletAmount: 0,
    }), 0);
    assert.equal(computeOnlineRemainingToPay({
      paymentMethod: 'cod',
      invoiceStatus: 'pending',
      paymentStatus: 'unpaid',
      awaitingTransfer: false,
      grandTotal: 499000,
    }), 0);
    assert.equal(computeOnlineRemainingToPay({
      paymentMethod: 'bank_transfer',
      invoiceStatus: 'cancelled',
      paymentStatus: 'unpaid',
      awaitingTransfer: true,
      grandTotal: 499000,
    }), 0);
  });
});

describe('computeLineReturnUnitValue & computeReturnSummary', () => {
  it('discounts line unit value proportionally when voucher was applied', () => {
    const unit = computeLineReturnUnitValue(
      { unitPrice: 499000, quantity: 1, lineTotal: 499000 },
      50000,
      998000,
    );
    // 499000 * (948000 / 998000) = 474000
    assert.equal(unit, 474000);
  });

  it('computes refund summary and exchange pay-more/refund balances accurately', () => {
    const lines = [
      { invoiceDetailId: 1, returnable: 2, unitValue: 299000 },
      { invoiceDetailId: 2, returnable: 1, unitValue: 499000 },
    ];
    const refundSummary = computeReturnSummary({
      lines,
      quantities: { 1: 1 },
      mode: 'refund',
    });
    assert.equal(refundSummary.returnedValue, 299000);
    assert.equal(refundSummary.refundAmount, 299000);
    assert.equal(refundSummary.customerPayMore, 0);

    const exchangeMore = computeReturnSummary({
      lines,
      quantities: { 1: 1 },
      exchangeItems: [{ variantId: 99, price: 499000, quantity: 1 }],
      mode: 'exchange',
    });
    assert.equal(exchangeMore.returnedValue, 299000);
    assert.equal(exchangeMore.exchangeTotal, 499000);
    assert.equal(exchangeMore.customerPayMore, 200000);
    assert.equal(exchangeMore.refundAmount, 0);

    const exchangeRefund = computeReturnSummary({
      lines,
      quantities: { 2: 1 },
      exchangeItems: [{ variantId: 10, price: 299000, quantity: 1 }],
      mode: 'exchange',
    });
    assert.equal(exchangeRefund.customerPayMore, 0);
    assert.equal(exchangeRefund.refundAmount, 200000);
  });
});

describe('validateOnlineReturnRequest', () => {
  it('requires items, reason, and bank account when bank_transfer selected', () => {
    assert.equal(validateOnlineReturnRequest({ selectedLines: [], reason: 'Chật', refundMethod: 'wallet' }).valid, false);
    assert.equal(validateOnlineReturnRequest({ selectedLines: [{ id: 1 }], reason: ' ', refundMethod: 'wallet' }).valid, false);
    assert.equal(validateOnlineReturnRequest({ selectedLines: [{ id: 1 }], reason: 'Không vừa size', refundMethod: 'bank_transfer', bankAccountId: '' }).valid, false);
    assert.equal(validateOnlineReturnRequest({ selectedLines: [{ id: 1 }], reason: 'Không vừa size', refundMethod: 'bank_transfer', bankAccountId: 12 }).valid, true);
    assert.equal(validateOnlineReturnRequest({ selectedLines: [{ id: 1 }], reason: 'Không vừa size', refundMethod: 'wallet' }).valid, true);
  });
});

describe('validatePosReturnState', () => {
  it('requires QR payment or manual confirmation when exchange balance uses bank_transfer', () => {
    const blocked = validatePosReturnState({
      chosenCount: 1,
      reason: 'Đổi áo hoodie',
      mode: 'exchange',
      missingReplacement: false,
      customerPayMore: 150000,
      exchangePayMethod: 'bank_transfer',
      exchangeQrPaid: false,
      exchangeManualConfirmed: false,
    });
    assert.equal(blocked.valid, false);

    const qrPaidOk = validatePosReturnState({
      chosenCount: 1,
      reason: 'Đổi áo hoodie',
      mode: 'exchange',
      missingReplacement: false,
      customerPayMore: 150000,
      exchangePayMethod: 'bank_transfer',
      exchangeQrPaid: true,
      exchangeManualConfirmed: false,
    });
    assert.equal(qrPaidOk.valid, true);

    const cashShort = validatePosReturnState({
      chosenCount: 1,
      reason: 'Đổi áo hoodie',
      mode: 'exchange',
      missingReplacement: false,
      customerPayMore: 150000,
      exchangePayMethod: 'cash',
      exchangeCashGiven: 100000,
    });
    assert.equal(cashShort.valid, false);
  });
});
