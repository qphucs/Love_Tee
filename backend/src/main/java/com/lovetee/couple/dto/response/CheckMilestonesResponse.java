package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;
import java.util.List;

/** POST /couples/{coupleId}/check-milestones: milestones reached by this call (empty when nothing new). */
public record CheckMilestonesResponse(Integer coupleId, long loveDays, List<CoupleRewardResponse> newRewards,
                                      LocalDateTime serverNow) {
}
