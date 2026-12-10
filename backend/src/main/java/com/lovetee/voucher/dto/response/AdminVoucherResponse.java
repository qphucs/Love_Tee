package com.lovetee.voucher.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Row of GET /admin/vouchers. issuedCount: records given to customers (milestones, shop); usedCount: vouchers.used_count;
 * activeCount: issued records still usable. locked = already used or issued: code, type, value, couple-only and start
 * date can no longer change.
 */
public record AdminVoucherResponse(
        Integer voucherId,
        String code,
        String title,
        String discountType,
        String discountTypeLabel,
        BigDecimal discountValue,
        BigDecimal minInvoiceValue,
        BigDecimal maxDiscountAmount,
        Integer usageLimit,
        Integer usedCount,
        Boolean isCoupleOnly,
        Boolean isPublic,
        LocalDateTime startDate,
        LocalDateTime endDate,
        Boolean isActive,
        String summary,
        long issuedCount,
        long activeCount,
        List<VoucherLinkedMilestoneResponse> linkedMilestones,
        boolean locked,
        String lockedReason,
        /** discount | shipping | gift and its label. */
        String group,
        String groupLabel,
        /** all | online | pos and its label. */
        String channel,
        String channelLabel,
        Boolean firstOrderOnly,
        /** Gift vouchers only. */
        VoucherGiftResponse gift) {
}
