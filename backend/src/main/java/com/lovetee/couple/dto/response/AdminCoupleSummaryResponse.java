package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;
import java.time.LocalDate;

/**
 * Row of GET /admin/couples. anniversaryDate starts the counter; pairedAt records acceptance and stays null until accepted.
 * endedAt freezes the counter after a member leaves. loveDays is measured at serverNow.
 */
public record AdminCoupleSummaryResponse(
        Integer coupleId,
        String coupleName,
        String status,
        AdminCoupleMemberResponse owner,
        AdminCoupleMemberResponse partner,
        LocalDateTime createdAt,
        LocalDateTime pairedAt,
        LocalDate anniversaryDate,
        String couplePhotoUrl,
        LocalDateTime endedAt,
        Long loveDays,
        Integer sharedPoints,
        long achievedCount,
        long claimedCount,
        LocalDateTime inviteExpiresAt,
        LocalDateTime serverNow) {
}
