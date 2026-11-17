package com.lovetee.product.dto.admin;

import jakarta.validation.constraints.Min;
import lombok.Data;

/** Body of PUT /admin/product-images/{id}; only the fields that are sent are changed. */
@Data
public class ProductImageUpdateRequest {

    private Boolean isThumbnail;

    @Min(value = 0, message = "Thứ tự hiển thị không được âm")
    private Integer displayOrder;

    /** false = remove the image from the product (soft delete). */
    private Boolean isActive;
}
