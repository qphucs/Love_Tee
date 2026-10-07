package com.lovetee.couple.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * Body of POST /couples: creates a pending couple and invites the partner by phone. The love-day count starts on the
 * day the partner accepts, so no anniversary date is taken from the customer.
 */
@Data
public class CreateCoupleRequest {

    @NotBlank(message = "Vui lòng nhập tên cặp đôi")
    @Size(max = 100, message = "Tên cặp đôi tối đa 100 ký tự")
    private String coupleName;

    @NotBlank(message = "Vui lòng nhập số điện thoại người ấy")
    @Pattern(regexp = "^0[0-9]{9}$", message = "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0")
    private String partnerPhone;
}
