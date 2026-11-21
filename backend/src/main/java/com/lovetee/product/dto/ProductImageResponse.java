package com.lovetee.product.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductImageResponse {
    private Long imageId;
    private String imageUrl;
    private Boolean isThumbnail;
    private Integer displayOrder;
    private Boolean isActive;
    /** null = main image of the product. */
    private Integer colorId;
}
