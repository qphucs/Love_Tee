package com.lovetee.product.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductVariantResponse {
    private Long variantId;
    private String sku;
    /** male, female, unisex */
    private String gender;
    private String size;
    private String color;
    /** Price of this shirt bought on its own now (sale applied). */
    private BigDecimal price;
    /** Original price: price override when set, otherwise the product base price. */
    private BigDecimal originalPrice;
    private BigDecimal priceOverride;
    /** Admin view only (null in the shop): cost of one unit, weighted average of the purchase prices. */
    private BigDecimal costPrice;
    private Integer weightG;
    /** Shop: what can still be ordered (stock minus pending online orders). Admin: stock on hand. */
    private Integer stockQuantity;
    /** Admin only: held for online orders waiting for confirmation. */
    private Integer reservedQuantity;
    /** Admin only: stock on hand minus reserved. */
    private Integer availableQuantity;
    private Boolean isActive;
}
