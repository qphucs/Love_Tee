package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;

/** Voucher issued to the couple (admin couple detail). */
public record AdminCoupleVoucherResponse(Integer customerVoucherId, String code, String title, String status,
                                         String source, Integer milestoneId, LocalDateTime assignedAt,
                                         LocalDateTime expiresAt, LocalDateTime usedAt) {
}
