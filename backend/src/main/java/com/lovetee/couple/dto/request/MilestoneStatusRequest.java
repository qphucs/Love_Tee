package com.lovetee.couple.dto.request;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

/** Body of PUT /admin/milestones/{id}/status. */
@Data
public class MilestoneStatusRequest {

    @NotNull(message = "Thiếu trạng thái bật/tắt")
    private Boolean isActive;
}
