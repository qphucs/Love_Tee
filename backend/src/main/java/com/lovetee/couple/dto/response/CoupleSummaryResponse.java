package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;
import java.util.List;

/**
 * GET /me/couple/summary: everything the "Hồ sơ couple" page needs, in one of four states.
 * state: single (no couple, no invitation) | invited (the customer sent an invitation that waits) | received
 * (invitations wait for the customer) | active. couple = GET /me/couple (null when single / received);
 * invitations = invitations sent to the customer (empty while in an active couple).
 */
public record CoupleSummaryResponse(String state, String myLoveId, int loveIdChangesLeftToday, MyCoupleResponse couple,
                                    List<ReceivedInvitationResponse> invitations, LocalDateTime serverNow) {

    public static final String SINGLE = "single";
    public static final String INVITED = "invited";
    public static final String RECEIVED = "received";
    public static final String ACTIVE = "active";
}
