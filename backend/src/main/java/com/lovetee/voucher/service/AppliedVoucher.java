package com.lovetee.voucher.service;

import java.math.BigDecimal;

/**
 * A voucher accepted for an order. customerVoucherId is null for a public code never issued to the customer.
 * label: "LOVE10 - Giảm 10%" (code and value); the code alone when it was not given.
 */
public record AppliedVoucher(Integer voucherId, Integer customerVoucherId, String code, String discountType,
                             BigDecimal discountAmount, String label) {

    public AppliedVoucher(Integer voucherId, Integer customerVoucherId, String code, String discountType,
                          BigDecimal discountAmount) {
        this(voucherId, customerVoucherId, code, discountType, discountAmount, code);
    }
}
