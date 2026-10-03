package com.lovetee.product;
import lombok.Data;
import java.math.BigDecimal;
@Data
public class ProductVariantDTO {
    private Integer variantId;
    private String sku;
    private String barcode;
    private String gender;
    private String size;
    private String color;
    private BigDecimal price;
    private BigDecimal priceOverride;
    private Integer stockQuantity;
    private Boolean isActive;
}