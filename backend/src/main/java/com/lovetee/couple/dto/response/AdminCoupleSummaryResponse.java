package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;

/**
 * Row of GET /admin/couples. pairedAt: start of the love-day counter (null until accepted); endedAt: a member left.
 * loveDays at serverNow (the page keeps counting from pairedAt).
 */
public record AdminCoupleSummaryResponse(
        Integer coupleId,
        String coupleName,
        String status,
        AdminCoupleMemberResponse owner,
        AdminCoupleMemberResponse partner,
        LocalDateTime createdAt,
        LocalDateTime pairedAt,
        LocalDateTime endedAt,
        Long loveDays,
        Integer sharedPoints,
        long achievedCount,
        long claimedCount,
        LocalDateTime inviteExpiresAt,
        LocalDateTime serverNow) {
}
