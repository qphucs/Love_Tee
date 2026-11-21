package com.lovetee.couple.dto.response;

/**
 * GET /couples/lookup: who an ID LoveTee belongs to, masked ("Ngô T*** L***"), so the customer can check before
 * inviting. Never says whether that person is already in a couple.
 */
public record CoupleLookupResponse(String loveId, String maskedName, String avatarUrl, int lookupsLeftThisHour) {
}
