package com.lovetee.product.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductVariantResponse {
    private Long variantId;
    private String sku;
    private String barcode;
    /** male, female, unisex */
    private String gender;
    private String size;
    private String color;
    /** Selling price: price override when set, otherwise the product base price. */
    private BigDecimal price;
    private BigDecimal priceOverride;
    private Integer weightG;
    /** Total stock across all stores. */
    private Integer stockQuantity;
    private Boolean isActive;
    /** Stock per store; only filled in admin responses. */
    private List<InventoryResponse> inventories;
}
