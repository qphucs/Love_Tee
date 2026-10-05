package com.lovetee.product.dto.admin;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Body of PUT /admin/inventories: sets the stock of one variant in one store (0 = out of stock). */
@Data
public class InventoryUpdateRequest {

    @NotNull(message = "Vui lòng chọn cửa hàng/kho")
    private Integer storeId;

    @NotNull(message = "Thiếu biến thể")
    private Long variantId;

    @NotNull(message = "Vui lòng nhập số lượng tồn")
    @Min(value = 0, message = "Tồn kho không được âm")
    private Integer stockQuantity;

    @Size(max = 50, message = "Vị trí kệ tối đa 50 ký tự")
    private String shelfLocation;
}
