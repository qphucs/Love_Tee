package com.lovetee.product.dto.admin;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

/** Body of POST /admin/products/{id}/images. */
@Data
public class ProductImageRequest {

    @NotBlank(message = "Vui lòng chọn ảnh")
    @Pattern(regexp = "^(https?://|/uploads/).+", message = "Ảnh phải là ảnh tải lên hoặc đường dẫn http(s)")
    private String imageUrl;

    private Boolean isThumbnail;

    /** Empty = main image of the product; otherwise a colour the product has a variant in. */
    private Integer colorId;

    @Min(value = 0, message = "Thứ tự hiển thị không được âm")
    private Integer displayOrder;
}
