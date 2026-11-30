export function evaluateTransferStatus(transfer, expectedAmount = 0) {
  if (!transfer) {
    return { qrPaid: false, actualReceived: 0 };
  }
  const status = String(transfer.status || '').toLowerCase();
  const actualReceived = Math.round(Number(transfer.receivedAmount ?? transfer.paidAmount ?? (status === 'paid' ? transfer.amount : 0)) || 0);
  const expected = Math.round(Number(expectedAmount) || 0);
  const qrPaid = (status === 'paid' || status === 'completed' || status === 'confirmed')
    && actualReceived > 0
    && (expected <= 0 || actualReceived >= expected);
  return { qrPaid, actualReceived };
}
