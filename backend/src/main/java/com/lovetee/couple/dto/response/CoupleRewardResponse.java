package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;

/** A milestone reached by the couple. status: achieved (to claim), claimed, expired. */
public record CoupleRewardResponse(
        Integer rewardId,
        Integer milestoneId,
        String milestoneName,
        Integer requiredDays,
        String rewardType,
        String rewardSummary,
        String status,
        LocalDateTime achievedAt,
        LocalDateTime claimedAt,
        RewardVoucherResponse customerVoucher,
        Integer rewardPoints) {
}
