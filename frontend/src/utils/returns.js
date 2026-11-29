export const ONLINE_RETURN_REASONS = [
  'Không vừa size',
  'Sản phẩm lỗi / bung chỉ',
  'Giao nhầm mẫu / màu',
  'Màu sắc thực tế khác ảnh',
  'Đặt nhầm, muốn trả lại',
];

export const POS_RETURN_REASONS = [
  'Đổi size khác',
  'Đổi màu khác',
  'Sản phẩm lỗi kỹ thuật',
  'Khách đổi ý tại quầy',
];

/**
 * Computes how much an online order still needs paid via VietQR / bank transfer
 * (grandTotal minus walletAmount when transfer payment is still pending).
 */
export function computeOnlineRemainingToPay(invoice) {
  if (!invoice) return 0;
  const method = String(invoice.paymentMethod || '').toLowerCase();
  const status = String(invoice.invoiceStatus || '').toLowerCase();
  const paymentStatus = String(invoice.paymentStatus || '').toLowerCase();

  if (status === 'cancelled' || status === 'refunded' || paymentStatus === 'paid') {
    return 0;
  }
  const needsTransfer = Boolean(invoice.awaitingTransfer) || method === 'bank_transfer' || method === 'vnpay';
  if (!needsTransfer) return 0;

  const grandTotal = Math.max(0, Math.round(Number(invoice.grandTotal ?? invoice.totalAmount ?? 0)));
  const walletPaid = Math.max(0, Math.round(Number(invoice.walletAmount ?? 0)));
  return Math.max(0, grandTotal - walletPaid);
}

/**
 * Computes proportional post-voucher unit return value for an invoice line.
 */
export function computeLineReturnUnitValue(line, invoiceDiscount = 0, invoiceSubtotal = 0) {
  const qty = Math.max(1, Number(line?.quantity ?? line?.sold ?? 1));
  const rawLineTotal = Number(line?.lineTotal ?? (Number(line?.unitPrice || 0) * qty));
  const rawUnitPrice = Number(line?.unitPrice || (qty > 0 ? rawLineTotal / qty : 0));

  const sub = Number(invoiceSubtotal) || 0;
  const disc = Math.max(0, Number(invoiceDiscount) || 0);
  if (sub > 0 && disc > 0) {
    const ratio = Math.max(0, (sub - disc) / sub);
    return Math.max(0, Math.round(rawUnitPrice * ratio));
  }
  return Math.max(0, Math.round(rawUnitPrice));
}

/**
 * Computes live return / exchange monetary summary.
 */
export function computeReturnSummary({
  lines = [],
  quantities = {},
  exchangeItems = [],
  mode = 'refund',
}) {
  let returnedValue = 0;
  for (const line of lines) {
    const id = line.invoiceDetailId;
    const maxQty = Number(line.returnable ?? line.quantity ?? 0);
    const chosenQty = Math.min(maxQty, Math.max(0, Math.round(Number(quantities[id] || 0))));
    if (chosenQty <= 0) continue;

    const unitVal = Number(line.unitValue ?? line.unitPrice ?? 0);
    if (line.maxReturnableValue != null && chosenQty === maxQty && maxQty > 0) {
      returnedValue += Math.max(0, Math.round(Number(line.maxReturnableValue)));
    } else {
      returnedValue += Math.max(0, Math.round(unitVal * chosenQty));
    }
  }

  const exchangeTotal = mode === 'exchange'
    ? exchangeItems.reduce((sum, item) => sum + Math.max(0, Math.round(Number(item.price || 0) * Number(item.quantity || 0))), 0)
    : 0;

  const balance = mode === 'exchange' ? exchangeTotal - returnedValue : -returnedValue;
  const customerPayMore = mode === 'exchange' ? Math.max(0, balance) : 0;
  const refundAmount = mode === 'exchange' ? Math.max(0, -balance) : returnedValue;

  return {
    returnedValue,
    exchangeTotal,
    balance,
    customerPayMore,
    refundAmount,
  };
}

/**
 * Validates customer online return submission state.
 */
export function validateOnlineReturnRequest({
  selectedLines = [],
  reason = '',
  refundMethod = 'wallet',
  bankAccountId = null,
}) {
  if (!Array.isArray(selectedLines) || selectedLines.length === 0) {
    return { valid: false, error: 'Vui lòng chọn ít nhất 1 sản phẩm muốn trả.' };
  }
  if (!String(reason || '').trim()) {
    return { valid: false, error: 'Vui lòng chọn hoặc nhập lý do trả hàng.' };
  }
  if (!['wallet', 'bank_transfer'].includes(refundMethod)) {
    return { valid: false, error: 'Phương thức hoàn tiền không hợp lệ.' };
  }
  if (refundMethod === 'bank_transfer' && !bankAccountId) {
    return { valid: false, error: 'Vui lòng chọn tài khoản ngân hàng nhận tiền hoàn.' };
  }
  return { valid: true, error: '' };
}

/**
 * Validates counter (POS) return / exchange submission state including VietQR payment when customer owes difference.
 */
export function validatePosReturnState({
  chosenCount = 0,
  reason = '',
  mode = 'refund',
  missingReplacement = false,
  refundAmount = 0,
  refundMethod = 'cash',
  customerPayMore = 0,
  exchangePayMethod = 'cash',
  exchangeCashGiven = null,
  exchangeQrPaid = false,
  exchangeManualConfirmed = false,
}) {
  if (chosenCount <= 0) {
    return { valid: false, error: 'Chọn ít nhất 1 sản phẩm để đổi / trả.' };
  }
  if (!String(reason || '').trim()) {
    return { valid: false, error: 'Vui lòng nhập lý do đổi / trả.' };
  }
  if (mode === 'exchange' && missingReplacement) {
    return { valid: false, error: 'Vui lòng chọn size / màu đổi sang cho tất cả dòng đã chọn.' };
  }
  if (mode === 'exchange' && customerPayMore > 0) {
    if (exchangePayMethod === 'bank_transfer') {
      if (!exchangeQrPaid && !exchangeManualConfirmed) {
        return { valid: false, error: 'Xác nhận khách đã chuyển khoản QR phần chênh lệch trước khi hoàn tất.' };
      }
    } else {
      const cashGivenNum = Number(exchangeCashGiven);
      if (!Number.isFinite(cashGivenNum) || cashGivenNum < Math.round(customerPayMore)) {
        return { valid: false, error: 'Tiền khách đưa phải lớn hơn hoặc bằng số tiền chênh lệch.' };
      }
    }
  }
  if (refundAmount > 0 && !['cash', 'bank_transfer'].includes(refundMethod)) {
    return { valid: false, error: 'Phương thức hoàn tiền tại quầy không hợp lệ.' };
  }
  return { valid: true, error: '' };
}
