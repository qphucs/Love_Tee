package com.lovetee.couple.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

/** Body of POST /couples/{coupleId}/invitations: invite (another) phone number while the couple is pending. */
@Data
public class CoupleInvitationRequest {

    @NotBlank(message = "Vui lòng nhập số điện thoại người ấy")
    @Pattern(regexp = "^0[0-9]{9}$", message = "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0")
    private String partnerPhone;
}
