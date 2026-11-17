package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;

/** Item of GET /admin/couple-milestone-rewards/gifts-to-fulfil ("Quà cần trao"): a claimed gift not handed over yet. */
public record GiftToFulfilResponse(
        Integer rewardId,
        Integer milestoneId,
        String milestoneName,
        Integer requiredDays,
        String description,
        LocalDateTime claimedAt,
        Integer coupleId,
        String coupleName,
        AdminCoupleMemberResponse owner,
        AdminCoupleMemberResponse partner) {
}
