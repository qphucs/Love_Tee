package com.lovetee.promotion.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class PromotionStatusRequest {

    @NotNull(message = "Vui lòng chọn bật hoặc tắt")
    private Boolean isActive;
}
