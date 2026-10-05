package com.lovetee.product.dto.admin;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/** Body of POST /admin/products (create) and PUT /admin/products/{id} (update). */
@Data
public class ProductUpsertRequest {

    @NotNull(message = "Vui lòng chọn danh mục")
    private Integer categoryId;

    @NotBlank(message = "Vui lòng nhập tên sản phẩm")
    @Size(max = 200, message = "Tên sản phẩm tối đa 200 ký tự")
    private String productName;

    /** Optional: generated from the name when empty. */
    @Size(max = 200, message = "Slug tối đa 200 ký tự")
    @Pattern(regexp = "^$|^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang")
    private String slug;

    private String description;

    @NotNull(message = "Vui lòng nhập giá bán")
    @DecimalMin(value = "0", message = "Giá bán không được âm")
    @Digits(integer = 13, fraction = 2, message = "Giá bán không hợp lệ")
    private BigDecimal priceBase;

    private Boolean allowCustomization;

    private Boolean isActive;

    /** Create only: variants to create together with the product. Ignored on update. */
    @Valid
    private List<VariantUpsertRequest> variants = new ArrayList<>();

    /** Create only: image URLs; the first one becomes the thumbnail. Ignored on update. */
    private List<@NotBlank(message = "Đường dẫn ảnh không được để trống") String> imageUrls = new ArrayList<>();
}
