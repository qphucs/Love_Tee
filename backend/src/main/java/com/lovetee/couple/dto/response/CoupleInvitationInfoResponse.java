package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;

/**
 * Invitation of a pending couple, seen by its owner. Invitations by ID LoveTee show the invited ID and the masked
 * name ("Ngô T*** L***"); old invitations by phone show only the phone typed by the owner (invitedPhone).
 */
public record CoupleInvitationInfoResponse(String invitedPhone, String invitedLoveId, String invitedName,
                                           LocalDateTime invitedAt, LocalDateTime expiresAt) {
}
