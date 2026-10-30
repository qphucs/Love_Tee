package com.lovetee.cart.dto;

import lombok.*;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CartItemResponse {
    private Long cartItemId;
    /** Product of the variant (null for bundles): the cart opens its colours and sizes to change them. */
    private Long productId;
    private Long variantId;
    private Long bundleId;
    private String productName;
    private String size;
    private String color;
    private Integer quantity;
    private BigDecimal unitPrice;
    private BigDecimal lineTotal;
    private String imageUrl;
    /**
     * false when the product, the variant or its category is no longer sold, or when the quantity is more than what can
     * still be ordered (stock minus pending online orders). Such a line blocks the checkout.
     */
    @Builder.Default
    private Boolean available = true;
    private String unavailableReason;
    /** What can still be ordered of this variant (null for bundles). */
    private Integer availableQuantity;
}
