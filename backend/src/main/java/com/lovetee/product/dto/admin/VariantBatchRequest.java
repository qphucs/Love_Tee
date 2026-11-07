package com.lovetee.product.dto.admin;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;
import java.util.List;

/** Body of POST /admin/products/{id}/variants/batch: one colour, one or more sizes the product does not have yet. */
@Data
public class VariantBatchRequest {

    @NotBlank(message = "Vui lòng chọn màu")
    @Size(max = 50, message = "Màu tối đa 50 ký tự")
    private String color;

    @NotEmpty(message = "Vui lòng chọn ít nhất một size")
    private List<@NotBlank(message = "Size không được để trống") @Size(max = 10, message = "Size tối đa 10 ký tự") String> sizes;

    /** Empty = use the product base price. */
    @DecimalMin(value = "0", message = "Giá riêng không được âm")
    @Digits(integer = 13, fraction = 2, message = "Giá riêng không hợp lệ")
    private BigDecimal priceOverride;
}
