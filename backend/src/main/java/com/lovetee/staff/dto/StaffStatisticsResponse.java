package com.lovetee.staff.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StaffStatisticsResponse {
    private long totalStaff;
    private long activeStaff;
    private long inactiveStaff;
    private long newThisMonth;
}
