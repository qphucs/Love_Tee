package com.lovetee.product.dto;

import com.lovetee.category.dto.CategoryResponse;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductDetailResponse {
    private Long productId;
    private String productCode;
    private String productName;
    private String slug;
    private String description;
    private CategoryResponse category;
    private BigDecimal priceBase;
    private BigDecimal minPrice;
    private BigDecimal maxPrice;
    private String thumbnailUrl;
    private Boolean allowCustomization;
    private Boolean allowPair;
    /** The price the admin set; null = two times the general price. */
    private BigDecimal pairPrice;
    /** What a pair costs. */
    private BigDecimal effectivePairPrice;
    private Boolean isActive;
    private Integer totalStock;
    /** Main images: shown when the chosen colour has no image of its own. */
    private List<ProductImageResponse> images;
    private List<ProductColorImagesResponse> colorImages;
    /** Only in the answer of a creation with its first stock receipt. */
    private String importDocumentCode;
    private List<ProductVariantResponse> variants;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
