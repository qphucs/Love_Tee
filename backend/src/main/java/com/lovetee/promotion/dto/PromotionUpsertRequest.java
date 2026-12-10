package com.lovetee.promotion.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

/** Body of POST /admin/promotions and PUT /admin/promotions/{id}. Cross-field rules: AdminPromotionService. */
@Data
public class PromotionUpsertRequest {

    @NotBlank(message = "Vui lòng nhập tên chương trình")
    @Size(max = 200, message = "Tên chương trình tối đa 200 ký tự")
    private String name;

    @NotNull(message = "Vui lòng nhập phần trăm giảm")
    @Min(value = 1, message = "Phần trăm giảm từ 1 đến 90")
    @Max(value = 90, message = "Phần trăm giảm từ 1 đến 90")
    private Integer discountPercent;

    @NotNull(message = "Vui lòng chọn thời gian bắt đầu")
    private LocalDateTime startsAt;

    @NotNull(message = "Vui lòng chọn thời gian kết thúc")
    private LocalDateTime endsAt;

    @NotEmpty(message = "Vui lòng chọn ít nhất một sản phẩm")
    private List<Long> productIds;

    /** null = on for a new campaign, unchanged on update. */
    private Boolean isActive;
}
