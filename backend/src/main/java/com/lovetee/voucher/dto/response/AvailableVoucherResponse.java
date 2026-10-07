package com.lovetee.voucher.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Item of GET /vouchers/available: vouchers the customer could use for this order (issued ones and public codes not
 * used yet). eligible = false when the order does not meet a condition (reason tells which); discountAmount is the
 * expected discount for eligible ones.
 */
public record AvailableVoucherResponse(
        Integer voucherId,
        Integer customerVoucherId,
        String code,
        String title,
        String discountType,
        String summary,
        String conditions,
        Boolean isCoupleOnly,
        String source,
        String milestoneName,
        LocalDateTime expiresAt,
        boolean eligible,
        String reason,
        BigDecimal discountAmount) {
}
