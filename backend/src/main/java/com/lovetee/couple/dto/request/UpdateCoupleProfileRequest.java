package com.lovetee.couple.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;

import java.time.LocalDate;

/** Editable relationship start date for the couple's Love Day profile. */
public record UpdateCoupleProfileRequest(
        @NotNull(message = "Vui lòng chọn ngày bắt đầu yêu")
        @PastOrPresent(message = "Ngày bắt đầu yêu không được ở tương lai")
        LocalDate anniversaryDate) {
}
