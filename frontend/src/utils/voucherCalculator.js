/**
 * Pure helper functions for voucher discount calculation and ranking
 */

export function calculateVoucherDiscount(voucher, subtotal, shippingFee = 0) {
  if (!voucher || voucher.isActive === false) return 0;
  if (subtotal < (voucher.minInvoiceValue || 0)) return 0;

  if (voucher.endDate) {
    const expiry = new Date(voucher.endDate);
    if (!Number.isNaN(expiry.getTime()) && expiry < new Date()) {
      return 0;
    }
  }

  if (voucher.usageLeft !== null && voucher.usageLeft !== undefined && voucher.usageLeft <= 0) {
    return 0;
  }

  const type = String(voucher.discountType || 'FIXED').toUpperCase();
  let discount = 0;

  if (type === 'PERCENT' || type === 'PERCENTAGE') {
    discount = Math.round((subtotal * (voucher.discountValue || 0)) / 100);
    if (voucher.maxDiscountAmount && voucher.maxDiscountAmount > 0) {
      discount = Math.min(discount, voucher.maxDiscountAmount);
    }
  } else if (type === 'FIXED' || type === 'AMOUNT') {
    discount = Math.min(voucher.discountValue || 0, subtotal);
  } else if (type === 'FREE_SHIPPING' || type === 'FREESHIP') {
    discount = Math.min(voucher.discountValue || shippingFee, shippingFee);
  }

  return Math.max(0, discount);
}

export function rankVouchers(vouchers, subtotal, shippingFee = 0) {
  return (vouchers || [])
    .map((v) => {
      const discountAmount = calculateVoucherDiscount(v, subtotal, shippingFee);
      const isEligible = subtotal >= (v.minInvoiceValue || 0) && discountAmount > 0;
      return { ...v, discountAmount, isEligible };
    })
    .filter((v) => v.isEligible)
    .sort((a, b) => {
      if (b.discountAmount !== a.discountAmount) {
        return b.discountAmount - a.discountAmount;
      }
      return (a.minInvoiceValue || 0) - (b.minInvoiceValue || 0);
    });
}
