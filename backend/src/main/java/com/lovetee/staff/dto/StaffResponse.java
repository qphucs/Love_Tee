package com.lovetee.staff.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StaffResponse {
    private Integer staffId;
    private Integer accountId;
    private String staffCode;
    private String fullName;
    private String email;
    private String phone;
    private String positionName;
    private String role;
    private Integer storeId;
    private String storeName;
    private String storeCode;
    private Boolean isActive;
    private String accountStatus;
    private LocalDateTime createdAt;
}
