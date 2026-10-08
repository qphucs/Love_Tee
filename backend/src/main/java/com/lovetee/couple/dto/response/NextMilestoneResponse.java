package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;

/**
 * The next active milestone not reached yet. reachesAt = pairedAt + requiredDays (the page calls check-milestones
 * when its counter passes it). progressPercent: progress from the previous milestone (or day 0) at serverNow.
 */
public record NextMilestoneResponse(Integer milestoneId, String milestoneName, Integer requiredDays, long daysLeft,
                                    LocalDateTime reachesAt, String rewardSummary, int progressPercent) {
}
