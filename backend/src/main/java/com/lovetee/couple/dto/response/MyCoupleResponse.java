package com.lovetee.couple.dto.response;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * GET /me/couple: the active couple of the signed-in customer, or the invitation the customer sent (pending);
 * data null when there is none.
 * pending: name, owner and invitation only. active: pairedAt starts the love-day counter; loveDays is computed by
 * the backend at serverNow, the page keeps counting from pairedAt with the offset serverNow - browser time.
 */
public record MyCoupleResponse(
        Integer coupleId,
        String coupleName,
        String status,
        boolean isOwner,
        LocalDateTime createdAt,
        LocalDateTime pairedAt,
        LocalDate anniversaryDate,
        Long loveDays,
        Integer sharedPoints,
        CoupleMemberResponse owner,
        CoupleMemberResponse partner,
        CoupleInvitationInfoResponse invitation,
        NextMilestoneResponse nextMilestone,
        List<CoupleRewardResponse> rewards,
        List<MilestoneTimelineItemResponse> timeline,
        LocalDateTime serverNow) {
}
