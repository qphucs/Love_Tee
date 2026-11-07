package com.lovetee.couple.dto.response;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Item of GET /me/couple-invitations: what the invited customer may see before accepting (inviter and couple name
 * only, no love date, vouchers or points).
 */
public record ReceivedInvitationResponse(Integer coupleId, String coupleName, String inviterName,
                                         LocalDate anniversaryDate, LocalDateTime invitedAt, LocalDateTime expiresAt) {
}
