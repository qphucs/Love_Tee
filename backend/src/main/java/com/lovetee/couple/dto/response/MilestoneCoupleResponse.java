package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;

/** Item of GET /admin/milestones/{id}/couples: a couple that reached the milestone and what happened to the reward. */
public record MilestoneCoupleResponse(
        Integer rewardId,
        String rewardStatus,
        LocalDateTime achievedAt,
        LocalDateTime claimedAt,
        LocalDateTime fulfilledAt,
        Integer coupleId,
        String coupleName,
        String coupleStatus,
        AdminCoupleMemberResponse owner,
        AdminCoupleMemberResponse partner) {
}
