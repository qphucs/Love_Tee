package com.lovetee.cart.dto;

import lombok.*;

import java.math.BigDecimal;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CartResponse {
    private List<CartItemResponse> items;
    /** Total of the lines that can be bought (unavailable lines are not counted). */
    private BigDecimal subtotalAmount;
    /** true while a line can no longer be bought: the checkout is refused until it is removed. */
    private boolean hasUnavailableItems;
}
