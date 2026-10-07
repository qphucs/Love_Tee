package com.lovetee.checkout.dto;

import java.math.BigDecimal;
import java.util.List;

/** Money breakdown of an online invoice: grandTotal = subtotal + customizationFee - discount + shipping (never negative). */
public record InvoiceTotals(
        BigDecimal subtotalAmount,
        BigDecimal customizationFee,
        BigDecimal discountAmount,
        BigDecimal shippingFee,
        BigDecimal grandTotal,
        List<AppliedVoucherResponse> appliedVouchers) {
}
