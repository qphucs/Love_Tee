package com.lovetee.product.dto.admin;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

/** Requests and responses of the size and colour lists ("Size & màu sắc" of Quản lý sản phẩm). */
public final class ProductAttributeDtos {

    private ProductAttributeDtos() {
    }

    /** variantCount: active variants of products on sale that use the size (the text is compared without case). */
    public record SizeResponse(Integer sizeId, String name, Integer displayOrder, Boolean isActive, long variantCount,
                               LocalDateTime createdAt) {
    }

    public record ColorResponse(Integer colorId, String name, String hexCode, Integer displayOrder, Boolean isActive,
                                long variantCount, LocalDateTime createdAt) {
    }

    /** displayOrder empty = after the last one. */
    public record SizeCreateRequest(
            @NotBlank(message = "Vui lòng nhập tên size") @Size(max = 10, message = "Size tối đa 10 ký tự") String name,
            @Min(value = 0, message = "Thứ tự không được âm") Integer displayOrder) {
    }

    public record ColorCreateRequest(
            @NotBlank(message = "Vui lòng nhập tên màu") @Size(max = 50, message = "Tên màu tối đa 50 ký tự") String name,
            @NotBlank(message = "Vui lòng chọn mã màu") String hexCode,
            @Min(value = 0, message = "Thứ tự không được âm") Integer displayOrder) {
    }

    /** The name never changes (it is in the SKU of the variants); only the position can. */
    public record SizeUpdateRequest(@Min(value = 0, message = "Thứ tự không được âm") Integer displayOrder) {
    }

    /**
     * name empty = keep it. A new name changes what is shown only: the SKUs of the variants stay as they are, new variants
     * use the new name.
     */
    public record ColorUpdateRequest(
            @Size(max = 50, message = "Tên màu tối đa 50 ký tự") String name,
            @NotBlank(message = "Vui lòng chọn mã màu") String hexCode,
            @Min(value = 0, message = "Thứ tự không được âm") Integer displayOrder) {
    }

    /** Public: what the shop needs to draw a swatch. */
    public record ColorSwatchResponse(String name, String hexCode) {
    }
}
