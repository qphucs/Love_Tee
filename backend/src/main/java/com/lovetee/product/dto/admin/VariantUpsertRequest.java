package com.lovetee.product.dto.admin;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;

/**
 * Body of POST /admin/products/{id}/variants and PUT /admin/product-variants/{id}.
 * The SKU is generated ({product code}-{màu}-{size}) and never changes; gender, size and color are fixed after the
 * creation (they are the SKU), an update changes the barcode, the price and the weight only. The stock is not here:
 * it changes only through stock documents.
 */
@Data
public class VariantUpsertRequest {

    @Size(max = 50, message = "Mã vạch tối đa 50 ký tự")
    @Pattern(regexp = "^$|^[0-9A-Za-z-]+$", message = "Mã vạch chỉ gồm chữ, số và dấu gạch ngang")
    private String barcode;

    @NotBlank(message = "Vui lòng chọn giới tính")
    @Pattern(regexp = "^(male|female|unisex)$", message = "Giới tính phải là male, female hoặc unisex")
    private String gender;

    @NotBlank(message = "Vui lòng nhập size")
    @Size(max = 10, message = "Size tối đa 10 ký tự")
    private String size;

    @NotBlank(message = "Vui lòng nhập màu")
    @Size(max = 50, message = "Màu tối đa 50 ký tự")
    private String color;

    /** Empty = use the product base price. */
    @DecimalMin(value = "0", message = "Giá riêng không được âm")
    @Digits(integer = 13, fraction = 2, message = "Giá riêng không hợp lệ")
    private BigDecimal priceOverride;

    @Min(value = 1, message = "Khối lượng phải lớn hơn 0")
    private Integer weightG;

    /** true = the admin confirmed a sale price below the cost (giá vốn) of this variant (selling at a loss). */
    private Boolean confirmBelowCost;
}
