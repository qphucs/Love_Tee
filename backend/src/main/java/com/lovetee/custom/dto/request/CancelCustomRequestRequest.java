package com.lovetee.custom.dto.request;

import jakarta.validation.constraints.Size;
import lombok.Data;

/** Body of PUT /custom-requests/{id}/cancel. */
@Data
public class CancelCustomRequestRequest {

    @Size(max = 1000, message = "Lý do tối đa 1000 ký tự")
    private String reason;
}
