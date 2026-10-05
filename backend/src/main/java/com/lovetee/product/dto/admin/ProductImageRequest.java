package com.lovetee.product.dto.admin;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

/** Body of POST /admin/products/{id}/images. */
@Data
public class ProductImageRequest {

    @NotBlank(message = "Vui lòng nhập đường dẫn ảnh")
    @Pattern(regexp = "^https?://.+", message = "Đường dẫn ảnh phải bắt đầu bằng http:// hoặc https://")
    private String imageUrl;

    private Boolean isThumbnail;

    @Min(value = 0, message = "Thứ tự hiển thị không được âm")
    private Integer displayOrder;
}
