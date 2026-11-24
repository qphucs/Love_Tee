import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPosPaymentLines,
  buildVietQrUrl,
  computePosPaymentState,
  evaluateTransferStatus,
} from './posPayment.js';

test('computePosPaymentState never marks ready when total is 0', () => {
  const state = computePosPaymentState({
    total: 0,
    mode: 'bank_transfer',
    amounts: { cash: null, bank_transfer: null },
    cashGiven: null,
    received: true,
    transfer: { status: 'paid', amount: 100000, receivedAmount: 100000 },
  });

  assert.equal(state.valid, false);
  assert.equal(state.problem, 'Chưa có số tiền cần thanh toán');
});

test('computePosPaymentState rejects bank_transfer when QR amount mismatches order total', () => {
  const state = computePosPaymentState({
    total: 299000,
    mode: 'bank_transfer',
    amounts: { cash: null, bank_transfer: null },
    cashGiven: null,
    received: false,
    transfer: {
      transferId: 10,
      transferCode: 'LTQ000010',
      status: 'paid',
      amount: 100000,
      receivedAmount: 100000,
    },
  });

  assert.equal(state.qrPaid, false);
  assert.equal(state.qrMismatch, true);
  assert.equal(state.valid, false);
  assert.match(state.problem, /khác số cần chuyển/);
});

test('computePosPaymentState enables bank_transfer once matching QR amount is paid', () => {
  const state = computePosPaymentState({
    total: 299000,
    mode: 'bank_transfer',
    amounts: { cash: null, bank_transfer: null },
    cashGiven: null,
    received: false,
    transfer: {
      transferId: 12,
      transferCode: 'LTQ000012',
      status: 'paid',
      amount: 299000,
      receivedAmount: 299000,
    },
  });

  assert.equal(state.qrPaid, true);
  assert.equal(state.qrMismatch, false);
  assert.equal(state.valid, true);
  assert.equal(state.problem, null);
});

test('computePosPaymentState requires confirmation for bank transfer portion in split mode', () => {
  const pendingSplit = computePosPaymentState({
    total: 499000,
    mode: 'split',
    amounts: { cash: 200000, bank_transfer: 299000 },
    cashGiven: null,
    received: false,
    transfer: {
      transferId: 15,
      transferCode: 'LTQ000015',
      status: 'pending',
      amount: 299000,
    },
  });

  assert.equal(pendingSplit.nonCash, 299000);
  assert.equal(pendingSplit.valid, false);
  assert.equal(pendingSplit.problem, 'Xác nhận đã nhận tiền chuyển khoản');

  const paidSplit = computePosPaymentState({
    total: 499000,
    mode: 'split',
    amounts: { cash: 200000, bank_transfer: 299000 },
    cashGiven: 200000,
    received: true,
    transfer: {
      transferId: 15,
      transferCode: 'LTQ000015',
      status: 'paid',
      amount: 299000,
      receivedAmount: 299000,
    },
  });

  assert.equal(paidSplit.qrPaid, true);
  assert.equal(paidSplit.valid, true);
  assert.equal(paidSplit.problem, null);

  const paymentLines = buildPosPaymentLines({
    lines: paidSplit.lines,
    given: paidSplit.given,
    split: true,
    transfer: { transferId: 15, transferCode: 'LTQ000015' },
    qrPaid: paidSplit.qrPaid,
    reference: '',
  });
  assert.equal(paymentLines.length, 2);
  assert.deepEqual(paymentLines[1], {
    method: 'bank_transfer',
    label: 'Chuyển khoản',
    amount: 299000,
    cashGiven: null,
    note: 'QR LTQ000015',
    transferId: 15,
  });
});

test('evaluateTransferStatus rejects stale paid transfer when expected amount changes', () => {
  const result = evaluateTransferStatus(
    { status: 'paid', amount: 299000, receivedAmount: 299000 },
    499000,
  );
  assert.equal(result.qrPaid, false);
  assert.equal(result.qrMismatch, true);
});

test('buildVietQrUrl encodes exact amount and transfer reference', () => {
  const url = buildVietQrUrl({ amount: 299000, content: 'LTQ000123' });
  assert.match(url, /amount=299000/);
  assert.match(url, /addInfo=LTQ000123/);
});
