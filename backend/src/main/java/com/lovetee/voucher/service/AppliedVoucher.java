package com.lovetee.voucher.service;

import java.math.BigDecimal;

/** A voucher accepted for an order. customerVoucherId is null for a public code never issued to the customer. */
public record AppliedVoucher(Integer voucherId, Integer customerVoucherId, String code, String discountType,
                             BigDecimal discountAmount) {
}
