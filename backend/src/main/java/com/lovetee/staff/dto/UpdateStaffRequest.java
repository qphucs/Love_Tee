package com.lovetee.staff.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateStaffRequest {

    @NotBlank(message = "Họ và tên không được để trống")
    @Size(max = 100, message = "Họ và tên tối đa 100 ký tự")
    private String fullName;

    /** Read only: a different email is refused (the sign-in email never changes). */
    @Email(message = "Email không đúng định dạng")
    private String email;

    private String phone;

    private String positionName;

    /** Lương / giờ (₫), không âm; trống = chưa đặt. */
    @jakarta.validation.constraints.PositiveOrZero(message = "Lương / giờ không được âm")
    @jakarta.validation.constraints.Max(value = 10_000_000, message = "Lương / giờ tối đa 10.000.000 ₫")
    private java.math.BigDecimal hourlyWage;

    private Boolean isActive;
}
