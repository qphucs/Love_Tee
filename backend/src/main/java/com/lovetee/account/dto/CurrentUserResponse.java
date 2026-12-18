package com.lovetee.account.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

/** Signed-in account as returned by login, register, refresh-token and GET /me. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CurrentUserResponse {
    private Integer accountId;
    private String email;
    /** customer, staff or admin */
    private String role;
    private String status;
    /** false = signed up with Google and no password yet ("Đặt mật khẩu" instead of "Đổi mật khẩu"). */
    private Boolean hasPassword;

    private String fullName;
    private String phone;

    /** Filled for customer accounts and for admins (who also shop as a customer). */
    private Long customerId;
    private String customerCode;
    private String gender;
    private LocalDate dob;
    private Integer totalPoints;
    /** Profile picture and ID LoveTee of the customer profile (header, account area). */
    private String avatarUrl;
    private String loveId;

    /** Filled for staff and admin accounts (the staff profile is the seller at the counter). */
    private Integer staffId;
    private String staffCode;
    private String positionName;
}
