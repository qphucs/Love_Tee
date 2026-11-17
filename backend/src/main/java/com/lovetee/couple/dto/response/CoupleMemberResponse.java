package com.lovetee.couple.dto.response;

/** A member of a couple as seen by the couple itself (no contact details). */
public record CoupleMemberResponse(Integer customerId, String fullName) {
}
