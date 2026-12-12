package com.lovetee.couple.dto.response;

/**
 * One row of the public couple ranking (login page): only the couple's display name and days together.
 * No customer names, phones or ids leave the server here.
 */
public record CoupleRankingItemResponse(int rank, String coupleName, long loveDays) {
}
