package com.lovetee.cart.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.*;

/** Body of POST /cart/pairs: two shirts of one product (the same variant twice is fine), quantity = number of pairs. */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AddPairToCartRequest {
    @NotNull(message = "Vui lòng chọn áo 1")
    private Long firstVariantId;

    @NotNull(message = "Vui lòng chọn áo 2")
    private Long secondVariantId;

    @NotNull(message = "Vui lòng nhập số lượng")
    @Min(value = 1, message = "Số lượng phải lớn hơn 0")
    private Integer quantity;
}
