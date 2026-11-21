package com.lovetee.common.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

/** Body of the PUT .../status endpoints used to hide (false) or show (true) a record instead of deleting it. */
@Data
public class StatusUpdateRequest {

    @NotNull(message = "Thiếu trạng thái isActive")
    private Boolean isActive;
}
