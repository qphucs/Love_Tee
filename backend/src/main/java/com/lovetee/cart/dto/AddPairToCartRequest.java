package com.lovetee.cart.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * "Áo cặp": two shirts of the same product, each with its own size and colour (the same variant twice is allowed),
 * bought at the pair price. quantity = number of pairs (2 pairs = 4 shirts).
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AddPairToCartRequest {
    @NotNull(message = "Vui lòng chọn áo 1")
    private Long firstVariantId;

    @NotNull(message = "Vui lòng chọn áo 2")
    private Long secondVariantId;

    @NotNull(message = "Vui lòng nhập số cặp")
    @Min(value = 1, message = "Số cặp phải từ 1")
    @Max(value = 100, message = "Tối đa 100 cặp")
    private Integer quantity;
}
