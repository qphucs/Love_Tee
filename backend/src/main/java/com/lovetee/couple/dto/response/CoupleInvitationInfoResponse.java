package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;

/**
 * Invitation of a pending couple, seen by its owner. Who was invited is not returned: the answer is the same whether
 * the phone number belongs to a customer or not.
 */
public record CoupleInvitationInfoResponse(LocalDateTime invitedAt, LocalDateTime expiresAt) {
}
