package com.lovetee.couple.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** The shop's greeting for a couple's coming moment; voucherId = a voucher of "Quản lý voucher" to give (optional). */
@Data
public class CoupleGreetingRequest {
    @NotBlank(message = "Vui lòng nhập lời chúc")
    @Size(max = 400, message = "Lời chúc tối đa 400 ký tự")
    private String message;

    private Integer voucherId;
}
