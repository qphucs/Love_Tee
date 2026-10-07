package com.lovetee.couple.dto.response;

import java.time.LocalDate;
import java.util.List;

/**
 * GET /me/couples: the couple of the signed-in customer (data null when none).
 * pending: only name, owner and the invitation; anniversaryDate, loveDays, points and milestones are null/empty.
 * active: anniversaryDate is the day the partner accepted (shown as "Bên nhau từ"), loveDays counted by the backend.
 */
public record MyCoupleResponse(
        Integer coupleId,
        String coupleName,
        String status,
        boolean isOwner,
        LocalDate anniversaryDate,
        Long loveDays,
        Integer sharedPoints,
        CoupleMemberResponse owner,
        CoupleMemberResponse partner,
        CoupleInvitationInfoResponse invitation,
        NextMilestoneResponse nextMilestone,
        List<CoupleRewardResponse> rewards,
        List<MilestoneTimelineItemResponse> timeline) {
}
