package com.lovetee.voucher.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Item of GET /checkout/vouchers and GET /custom-requests/{id}/vouchers: vouchers the customer could use for this
 * order (own and couple vouchers, public codes not used yet). eligible = false with the reason when it cannot be used
 * for this order; discountAmount: the discount for this order; recommended: biggest discount of its kind.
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
        BigDecimal discountAmount,
        boolean recommended) {
}
