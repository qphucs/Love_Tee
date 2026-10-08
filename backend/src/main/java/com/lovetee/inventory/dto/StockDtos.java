package com.lovetee.inventory.dto;

import com.lovetee.common.response.PageResponse;
import jakarta.validation.constraints.*;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Requests and responses of the store stock screens (/api/v1/staff/inventory). */
public final class StockDtos {

    private StockDtos() {
    }

    /** One SKU of a store: stock 0 when the store never had it. */
    public record StockRow(Integer variantId, Long productId, String productName, String sku, String barcode,
                           String size, String color, BigDecimal price, int stock, String shelfLocation,
                           boolean active) {
    }

    /** Counts of the whole store (not only the current page) for the filter chips. */
    public record StockCounts(long total, long low, long out) {
    }

    public record StockList(Integer storeId, String storeCode, String storeName, PageResponse<StockRow> page,
                            StockCounts counts) {
    }

    public record Movement(Integer movementId, String type, String typeLabel, int changeQty, int qtyAfter,
                           String reason, Integer invoiceId, String invoiceCode, String createdByName,
                           LocalDateTime createdAt) {
    }

    /** "Nhập hàng": quantity received. */
    @Data
    public static class ImportRequest {
        private Integer storeId;

        @NotNull(message = "Vui lòng chọn sản phẩm")
        private Integer variantId;

        @NotNull(message = "Vui lòng nhập số lượng")
        @Min(value = 1, message = "Số lượng nhập phải lớn hơn 0")
        @Max(value = 100000, message = "Số lượng nhập tối đa 100.000")
        private Integer quantity;

        @Size(max = 255, message = "Ghi chú tối đa 255 ký tự")
        private String reason;

        @Size(max = 50, message = "Vị trí kệ tối đa 50 ký tự")
        private String shelfLocation;
    }

    /** "Điều chỉnh": the counted quantity, with the reason of the difference. */
    @Data
    public static class AdjustRequest {
        private Integer storeId;

        @NotNull(message = "Vui lòng chọn sản phẩm")
        private Integer variantId;

        @NotNull(message = "Vui lòng nhập số lượng thực tế")
        @Min(value = 0, message = "Số lượng thực tế không được âm")
        @Max(value = 100000, message = "Số lượng tối đa 100.000")
        private Integer actualQuantity;

        @NotBlank(message = "Vui lòng nhập lý do điều chỉnh")
        @Size(max = 255, message = "Lý do tối đa 255 ký tự")
        private String reason;
    }
}
