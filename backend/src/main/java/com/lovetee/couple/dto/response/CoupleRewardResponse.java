package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;

/**
 * A milestone reached by the couple. status: achieved ("Chờ nhận"), claimed, expired.
 * achievedAt = pairedAt + requiredDays; fulfilledAt: gift handed over by the shop.
 */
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
        LocalDateTime fulfilledAt,
        RewardVoucherResponse customerVoucher,
        Integer rewardPoints) {
}
