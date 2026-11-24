import { formatCurrency } from './formatCurrency.js';
import { PAY_METHODS } from '../components/pos/payMethods.js';

export const DEFAULT_BANK_ACCOUNT = {
  bankBin: '970436',
  bankName: 'MB Bank',
  accountNumber: '998877665544',
  accountHolder: 'LOVETEE SHOP',
};

/**
 * Builds a deterministic VietQR compact image URL for a given transfer amount and content.
 */
export function buildVietQrUrl({
  bankBin = DEFAULT_BANK_ACCOUNT.bankBin,
  accountNumber = DEFAULT_BANK_ACCOUNT.accountNumber,
  accountHolder = DEFAULT_BANK_ACCOUNT.accountHolder,
  amount,
  content,
}) {
  const safeAmount = Math.max(0, Math.round(Number(amount) || 0));
  const safeContent = encodeURIComponent(String(content || 'LOVETEE').trim() || 'LOVETEE');
  const safeHolder = encodeURIComponent(String(accountHolder || DEFAULT_BANK_ACCOUNT.accountHolder));
  return `https://api.vietqr.io/image/${bankBin}-${accountNumber}-compact.jpg?amount=${safeAmount}&addInfo=${safeContent}&accountName=${safeHolder}`;
}

/**
 * Evaluates whether a counter QR transfer matches the exact expected transfer amount and is settled.
 */
export function evaluateTransferStatus(transfer, expectedAmount) {
  const expected = Math.round(Number(expectedAmount) || 0);
  if (!transfer || expected <= 0) {
    return { qrPaid: false, qrMismatch: false, actualReceived: 0 };
  }
  const transferAmount = Math.round(Number(transfer.amount) || 0);
  const receivedAmount = Math.round(Number(transfer.receivedAmount ?? transfer.amount) || 0);
  const amountMatches = transferAmount === expected && receivedAmount === expected;

  if (transfer.status === 'mismatch') {
    return { qrPaid: false, qrMismatch: true, actualReceived: receivedAmount };
  }
  if (transfer.status === 'paid') {
    if (!amountMatches) {
      return { qrPaid: false, qrMismatch: true, actualReceived: receivedAmount };
    }
    return { qrPaid: true, qrMismatch: false, actualReceived: receivedAmount };
  }
  return { qrPaid: false, qrMismatch: false, actualReceived: 0 };
}

/**
 * Computes validation, change, remaining balance, and submit readiness for PosPaymentModal.
 * Ensures the "Sẵn sàng thanh toán" message and the disabled state of "Thanh toán" can never disagree.
 */
export function computePosPaymentState({
  total,
  mode,
  amounts,
  cashGiven,
  received,
  transfer,
}) {
  const safeTotal = Math.max(0, Math.round(Number(total) || 0));
  const split = mode === 'split';
  const lines = split
    ? { cash: Number(amounts?.cash) || 0, bank_transfer: Number(amounts?.bank_transfer) || 0 }
    : { cash: 0, bank_transfer: 0, [mode]: safeTotal };

  const paid = PAY_METHODS.reduce((sum, item) => sum + (lines[item.code] || 0), 0);
  const remaining = safeTotal - paid;
  const cash = lines.cash || 0;
  const given = cashGiven ?? (split ? cash : null);
  const change = given == null ? null : given - cash;
  const nonCash = lines.bank_transfer || 0;
  const cashOk = cash === 0 || (given != null && given >= cash);

  const { qrPaid, qrMismatch, actualReceived } = evaluateTransferStatus(transfer, nonCash);
  const transferConfirmed = nonCash === 0 || qrPaid || Boolean(received);

  let problem = null;
  if (safeTotal <= 0) {
    problem = 'Chưa có số tiền cần thanh toán';
  } else if (remaining > 0) {
    problem = `Còn thiếu ${formatCurrency(remaining)}`;
  } else if (remaining < 0) {
    problem = `Thừa ${formatCurrency(-remaining)} so với số phải trả`;
  } else if (!cashOk) {
    problem = given == null ? 'Nhập số tiền khách đưa' : `Khách đưa thiếu ${formatCurrency(cash - given)}`;
  } else if (qrMismatch && !received) {
    problem = `Số tiền nhận được (${formatCurrency(actualReceived)}) khác số cần chuyển (${formatCurrency(nonCash)})`;
  } else if (!transferConfirmed) {
    problem = 'Xác nhận đã nhận tiền chuyển khoản';
  }

  const valid = safeTotal > 0 && problem === null;

  return {
    total: safeTotal,
    split,
    lines,
    paid,
    remaining,
    cash,
    given,
    change,
    nonCash,
    cashOk,
    qrPaid,
    qrMismatch,
    actualReceived,
    transferConfirmed,
    problem,
    valid,
  };
}

/**
 * Formats normalized payment lines sent to POST /api/v2/pos/invoices.
 */
export function buildPosPaymentLines({ lines, given, split, transfer, qrPaid, reference }) {
  const trimmedRef = (reference || '').trim();
  return PAY_METHODS
    .filter((item) => (lines[item.code] || 0) > 0)
    .map((item) => {
      let note = null;
      if (item.code === 'bank_transfer') {
        if (qrPaid && transfer?.transferCode) {
          note = `QR ${transfer.transferCode}`;
        } else if (transfer?.transferCode && trimmedRef) {
          note = `QR ${transfer.transferCode} · Mã GD: ${trimmedRef}`;
        } else if (transfer?.transferCode) {
          note = `QR ${transfer.transferCode} (thu ngân xác nhận)`;
        } else if (trimmedRef) {
          note = `Mã giao dịch: ${trimmedRef}`;
        }
      } else if (item.code !== 'cash' && trimmedRef) {
        note = `Mã giao dịch: ${trimmedRef}`;
      }

      return {
        method: item.code,
        label: item.label,
        amount: lines[item.code],
        cashGiven: item.code === 'cash' ? given : null,
        note,
        transferId: item.code === 'bank_transfer' && qrPaid && transfer?.transferId
          ? transfer.transferId
          : null,
      };
    });
}
