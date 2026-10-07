package com.lovetee.couple.dto.response;

/** The next active milestone not reached yet. progressPercent: progress from the previous milestone (or day 0). */
public record NextMilestoneResponse(Integer milestoneId, String milestoneName, Integer requiredDays, long daysLeft,
                                    String rewardSummary, int progressPercent) {
}
