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
    /** customer, admin, manager, pos_staff */
    private String role;
    private String status;
    /** true for admin, manager and pos_staff: may open the admin area. */
    private boolean adminArea;

    private String fullName;
    private String phone;

    /** Filled for customer accounts. */
    private Long customerId;
    private String customerCode;
    private String gender;
    private LocalDate dob;
    private Integer totalPoints;

    /** Filled for staff accounts that have a staff profile. */
    private Integer staffId;
    private String staffCode;
    private String positionName;
}
