package com.lovetee.couple.dto.response;

/**
 * One step of the love-day timeline: every active milestone plus milestones already reached.
 * state: claimed, achieved (claim now), expired, locked (daysLeft until reached).
 */
public record MilestoneTimelineItemResponse(
        Integer milestoneId,
        String milestoneName,
        Integer requiredDays,
        String rewardType,
        String rewardSummary,
        String description,
        String state,
        Long daysLeft,
        CoupleRewardResponse reward) {
}
