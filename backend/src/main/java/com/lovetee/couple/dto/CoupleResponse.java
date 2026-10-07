package com.lovetee.couple.dto;

import com.lovetee.couple.entity.Couple;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/** Item of GET /me/couples (API contract 9.2). */
public record CoupleResponse(
        Integer coupleId,
        String coupleName,
        LocalDate anniversaryDate,
        long loveDays,
        Integer sharedPoints,
        String status,
        Integer ownerCustomerId,
        Integer partnerCustomerId) {

    public static CoupleResponse from(Couple couple) {
        long loveDays = couple.getAnniversaryDate() == null ? 0
                : Math.max(0, ChronoUnit.DAYS.between(couple.getAnniversaryDate(), LocalDate.now()));
        return new CoupleResponse(couple.getCoupleId(), couple.getCoupleName(), couple.getAnniversaryDate(), loveDays,
                couple.getSharedPoints(), couple.getStatus(), couple.getOwnerCustomerId(), couple.getPartnerCustomerId());
    }
}
