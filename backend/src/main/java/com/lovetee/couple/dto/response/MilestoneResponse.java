package com.lovetee.couple.dto.response;

/** Item of GET /milestones (public): active milestones by number of days. */
public record MilestoneResponse(Integer milestoneId, String milestoneName, Integer requiredDays, String rewardType,
                                String rewardSummary, String description) {
}
