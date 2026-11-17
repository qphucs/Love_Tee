package com.lovetee.couple.dto.response;

/** Couple member seen by the shop. */
public record AdminCoupleMemberResponse(Integer customerId, String customerCode, String fullName, String phone) {
}
