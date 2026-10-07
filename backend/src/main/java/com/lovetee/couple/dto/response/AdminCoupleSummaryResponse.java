package com.lovetee.couple.dto.response;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Row of GET /admin/couples. anniversaryDate / loveDays only for active couples (a pending couple has not started yet).
 */
public record AdminCoupleSummaryResponse(
        Integer coupleId,
        String coupleName,
        String status,
        AdminCoupleMemberResponse owner,
        AdminCoupleMemberResponse partner,
        LocalDate anniversaryDate,
        Long loveDays,
        Integer sharedPoints,
        long achievedCount,
        long claimedCount,
        LocalDateTime invitedAt,
        LocalDateTime createdAt) {
}
