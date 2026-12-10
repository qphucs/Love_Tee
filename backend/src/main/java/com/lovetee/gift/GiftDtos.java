package com.lovetee.gift;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** "Quà tặng": items handed over by gift vouchers. A gift is a product (is_gift = 1) with one SKU sold at 0 ₫. */
public final class GiftDtos {

    private GiftDtos() {
    }

    /**
     * One gift with its stock: reserved = units held by online orders waiting for confirmation, available = stock -
     * reserved; averageCost = moving average of the receipts; totalCost = stock × averageCost (value of what is in
     * stock); vouchers = gift vouchers on now or later that hand it over.
     */
    public record GiftResponse(Long productId, String productCode, Integer variantId, String sku, String name,
                               String description, String imageUrl, Integer weightG, boolean active, int stock,
                               int reserved, int available, BigDecimal averageCost, BigDecimal totalCost,
                               List<String> vouchers, LocalDateTime createdAt) {
    }

    /** Body of POST /admin/gifts and PUT /admin/gifts/{id}. */
    @Data
    public static class GiftUpsertRequest {

        @NotBlank(message = "Vui lòng nhập tên quà tặng")
        @Size(max = 150, message = "Tên quà tặng tối đa 150 ký tự")
        private String name;

        @Size(max = 2000, message = "Mô tả tối đa 2000 ký tự")
        private String description;

        @NotBlank(message = "Vui lòng chọn ảnh quà tặng")
        private String imageUrl;

        /** Shipping weight of one unit (grams); null = 100. */
        @Min(value = 1, message = "Cân nặng phải lớn hơn 0")
        @Max(value = 30000, message = "Cân nặng tối đa 30.000 g")
        private Integer weightG;
    }

    @Data
    public static class GiftStatusRequest {
        @jakarta.validation.constraints.NotNull(message = "Vui lòng chọn trạng thái")
        private Boolean isActive;
    }
}
