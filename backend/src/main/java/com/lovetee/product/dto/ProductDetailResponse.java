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
    /** Original shared price (giá bán chung, without sale). */
    private BigDecimal priceBase;
    /** Price range of a single shirt now (sale applied). */
    private BigDecimal minPrice;
    private BigDecimal maxPrice;
    /** Single and pair prices now, with the sale settings. */
    private ProductPricingResponse pricing;
    private String thumbnailUrl;
    private Boolean allowCustomization;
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
