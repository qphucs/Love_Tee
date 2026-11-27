package com.lovetee.voucher.dto.response;

import java.math.BigDecimal;

/**
 * POST /vouchers/validate. valid = false comes with the reason in message.
 * customerVoucherId is null for a public code that was never issued to the customer.
 */
public record VoucherValidateResponse(
        boolean valid,
        String message,
        Integer voucherId,
        Integer customerVoucherId,
        String code,
        String discountType,
        String summary,
        BigDecimal discountAmount,
        /** "LOVE10 - Giảm 10%"; the code alone when the code is unknown. */
        String label) {
}
