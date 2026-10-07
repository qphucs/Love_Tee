package com.lovetee.couple.dto.response;

import java.util.List;

/** POST /couples/{coupleId}/check-milestones: milestones reached by this call. */
public record CheckMilestonesResponse(Integer coupleId, long loveDays, List<CoupleRewardResponse> newRewards) {
}
