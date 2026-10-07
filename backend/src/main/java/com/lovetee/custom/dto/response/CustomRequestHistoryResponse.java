package com.lovetee.custom.dto.response;

import java.time.LocalDateTime;

/** One step of the custom request timeline; changedBy null = system. */
public record CustomRequestHistoryResponse(
        Long historyId,
        String statusFrom,
        String statusTo,
        String statusToLabel,
        String note,
        CustomRequestDetailResponse.HandledBy changedBy,
        LocalDateTime createdAt) {
}
