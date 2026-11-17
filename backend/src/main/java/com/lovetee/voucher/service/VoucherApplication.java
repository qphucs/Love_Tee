package com.lovetee.voucher.service;

import java.math.BigDecimal;
import java.util.List;

/** Result of applying the voucher codes typed for an order. */
public record VoucherApplication(List<AppliedVoucher> applied, List<RejectedVoucher> rejected) {

    public BigDecimal totalDiscount() {
        return applied.stream().map(AppliedVoucher::discountAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
