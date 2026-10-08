package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;
import java.util.List;

/** GET /me/couple-invitations: invitations waiting for the customer (empty while the customer is in a couple). */
public record CoupleInvitationsResponse(List<ReceivedInvitationResponse> invitations, LocalDateTime serverNow) {
}
