/**
 * The first stock-in slip of a new product is costed at "Giá gốc" (purchase price).
 * The backend refuses import lines without a unit cost, so the form must ask for it first.
 * Returns the error to show under "Giá gốc", or undefined when the form can be sent.
 */
export function importCostError(importLines, purchasePrice) {
  if (!Array.isArray(importLines) || importLines.length === 0) return undefined;
  return Number(purchasePrice) > 0 ? undefined : 'Nhập giá gốc (giá nhập) để lập phiếu nhập kho';
}
