package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;

/**
 * Invitation of a pending couple, seen by its owner: the phone typed by the owner and the dates. Whether that phone
 * belongs to a customer is never returned.
 */
public record CoupleInvitationInfoResponse(String invitedPhone, LocalDateTime invitedAt, LocalDateTime expiresAt) {
}
