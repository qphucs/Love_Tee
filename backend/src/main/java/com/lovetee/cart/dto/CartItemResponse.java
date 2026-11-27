package com.lovetee.cart.dto;

import lombok.*;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CartItemResponse {
    private Long cartItemId;
    /** Product of the variant: the cart opens its colours and sizes to change them. */
    private Long productId;
    private Long variantId;
    private String productName;
    private String size;
    private String color;
    /** male / female / unisex, as the variant (shown as Nam / Nữ on the cart and checkout lines). */
    private String gender;
    /** Shirts of a single line; number of pairs of a pair line. */
    private Integer quantity;
    /** Price of one unit now: the sale price of a single shirt, or this shirt's share of the pair price. */
    private BigDecimal unitPrice;
    /** Original price of one unit (struck through when it is above unitPrice). */
    private BigDecimal originalUnitPrice;
    private BigDecimal lineTotal;
    /** Shared by the two lines of a pair ("Áo cặp"); null = a shirt bought on its own. */
    private String pairGroupId;
    /** Pair lines: price of one pair now and its original price (two original prices). */
    private BigDecimal pairPrice;
    private BigDecimal pairOriginalPrice;
    private String imageUrl;
    /**
     * false when the product, the variant or its category is no longer sold, or when the quantity is more than what can
     * still be ordered (stock minus pending online orders). Such a line blocks the checkout.
     */
    @Builder.Default
    private Boolean available = true;
    private String unavailableReason;
    /** What can still be ordered of this variant. */
    private Integer availableQuantity;
}
