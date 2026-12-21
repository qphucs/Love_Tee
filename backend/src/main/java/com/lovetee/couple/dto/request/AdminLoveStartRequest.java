package com.lovetee.couple.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;

import java.time.LocalDate;

/** Body of PUT /admin/couples/{coupleId}/love-start: the day the couple started loving (counter starts at 00:00). */
public record AdminLoveStartRequest(
        @NotNull(message = "Vui lòng chọn ngày bắt đầu yêu")
        @PastOrPresent(message = "Ngày bắt đầu yêu không được ở tương lai")
        LocalDate loveStartDate) {
}
