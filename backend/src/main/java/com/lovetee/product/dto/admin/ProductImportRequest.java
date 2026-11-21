package com.lovetee.product.dto.admin;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/**
 * First stock receipt sent together with a new product. The variants have no id yet: a line names one by size and colour.
 * The product, its variants, its images and this receipt are written in one transaction.
 */
@Data
public class ProductImportRequest {

    /** The quantities of the lines must add up to exactly this total. */
    @NotNull(message = "Vui lòng nhập tổng số lượng nhập")
    @Min(value = 1, message = "Tổng số lượng nhập phải lớn hơn 0")
    private Integer declaredQuantity;

    @Size(max = 150, message = "Nhà cung cấp tối đa 150 ký tự")
    private String supplierName;

    @Size(max = 255, message = "Ghi chú tối đa 255 ký tự")
    private String note;

    @NotEmpty(message = "Phiếu cần ít nhất một sản phẩm")
    @Size(max = 200, message = "Một phiếu tối đa 200 dòng")
    @Valid
    private List<Line> lines = new ArrayList<>();

    @Data
    public static class Line {
        @NotBlank(message = "Vui lòng chọn size")
        private String size;

        @NotBlank(message = "Vui lòng chọn màu")
        private String color;

        @NotNull(message = "Vui lòng nhập số lượng")
        @Min(value = 1, message = "Số lượng nhập phải lớn hơn 0")
        @Max(value = 100000, message = "Số lượng tối đa 100.000")
        private Integer quantity;

        @NotNull(message = "Vui lòng nhập giá nhập")
        @DecimalMin(value = "0", inclusive = false, message = "Giá nhập phải lớn hơn 0")
        @Digits(integer = 13, fraction = 2, message = "Giá nhập không hợp lệ")
        private BigDecimal unitCost;
    }
}
