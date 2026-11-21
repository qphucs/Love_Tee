package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;

/** Change of the couple's shared points. */
public record CouplePointLogResponse(Integer logId, Integer pointsChange, String reason, Integer invoiceId,
                                     LocalDateTime createdAt) {
}
