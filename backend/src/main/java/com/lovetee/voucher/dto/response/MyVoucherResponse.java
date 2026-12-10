package com.lovetee.voucher.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Item of GET /me/vouchers. status is the effective one (an available voucher past expires_at is shown as expired
 * until the daily job stores it). source: milestone, admin or public. daysLeft only for available vouchers with an
 * expiry date.
 */
public record MyVoucherResponse(
        Integer customerVoucherId,
        Integer voucherId,
        String code,
        String title,
        String discountType,
        BigDecimal discountValue,
        BigDecimal maxDiscountAmount,
        BigDecimal minInvoiceValue,
        String summary,
        String conditions,
        Boolean isCoupleOnly,
        boolean sharedWithCouple,
        String source,
        String milestoneName,
        String status,
        LocalDateTime assignedAt,
        LocalDateTime expiresAt,
        LocalDateTime usedAt,
        Long daysLeft,
        /** "LOVE10 - Giảm 10%", "SALE50 - Giảm 50.000 ₫". */
        String label,
        /** discount | shipping | gift and its label. */
        String group,
        String groupLabel,
        /** all | online | pos */
        String channel,
        Boolean firstOrderOnly,
        /** Gift vouchers only. */
        VoucherGiftResponse gift) {
}
