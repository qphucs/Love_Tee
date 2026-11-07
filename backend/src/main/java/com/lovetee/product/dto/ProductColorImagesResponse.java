package com.lovetee.product.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/** The images of one colour of a product, shared by every size of that colour. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductColorImagesResponse {
    private Integer colorId;
    private String color;
    private String hexCode;
    private List<ProductImageResponse> images;
}
