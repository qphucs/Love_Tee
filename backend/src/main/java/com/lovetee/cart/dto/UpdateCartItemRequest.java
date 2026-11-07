package com.lovetee.cart.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.*;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UpdateCartItemRequest {
    @NotNull(message = "Quantity is required")
    @Min(value = 1, message = "Quantity must be at least 1")
    private Integer quantity;

    /**
     * Optional: another colour / size of the same product. When it is already a line of the cart, the two lines become
     * one (quantities added). Missing = the variant stays.
     */
    private Long variantId;
}
