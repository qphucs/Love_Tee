package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;

/**
 * Row of GET /admin/milestones. achievedCount: couples that reached it (all rewards); claimedCount: rewards claimed.
 * locked: some couple reached it, so required days and reward can no longer change (only on/off).
 */
public record AdminMilestoneResponse(
        Integer milestoneId,
        String milestoneCode,
        String milestoneName,
        Integer requiredDays,
        String rewardType,
        String rewardTypeLabel,
        AdminMilestoneVoucherResponse voucher,
        Integer rewardPoints,
        String description,
        Boolean isActive,
        String rewardSummary,
        long achievedCount,
        long claimedCount,
        boolean locked,
        LocalDateTime createdAt,
        LocalDateTime updatedAt) {
}
