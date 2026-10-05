package com.lovetee.product.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** One row of a product list (shop listing or admin table). */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductSummaryResponse {
    private Long productId;
    private String productName;
    private String slug;
    private Integer categoryId;
    private String categoryName;
    private BigDecimal priceBase;
    private BigDecimal minPrice;
    private BigDecimal maxPrice;
    private String thumbnailUrl;
    private Boolean allowCustomization;
    private Boolean isActive;
    private List<String> colors;
    private List<String> sizes;
    private Integer variantCount;
    private Integer totalStock;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
