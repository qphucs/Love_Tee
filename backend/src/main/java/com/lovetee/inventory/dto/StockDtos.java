package com.lovetee.inventory.dto;

import com.lovetee.common.response.PageResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** Requests and responses of the stock screens (/api/v1/staff/inventory, admin and staff). */
public final class StockDtos {

    private StockDtos() {
    }

    /**
     * One SKU: stock 0 when it was never stocked. reserved = quantity in online orders waiting for confirmation;
     * available = stock - reserved (what customers can still order, never below 0). active = the SKU can be sold.
     */
    public record StockRow(Integer variantId, Long productId, String productCode, String productName, String sku,
                           String size, String color, BigDecimal price, int stock, int reserved,
                           int available, String shelfLocation, boolean active, boolean gift) {

        /** gift = a gift item of the gift vouchers (shown as "Quà tặng"). */
        public StockRow(Integer variantId, Long productId, String productCode, String productName, String sku,
                        String size, String color, BigDecimal price, int stock, int reserved,
                        int available, String shelfLocation, boolean active) {
            this(variantId, productId, productCode, productName, sku, size, color, price, stock, reserved, available,
                    shelfLocation, active, false);
        }
    }

    /** Counts of the whole catalogue (not only the current page) for the filter chips. */
    public record StockCounts(long total, long low, long out) {
    }

    public record StockList(PageResponse<StockRow> page, StockCounts counts) {
    }

    /** One line of the stock history ("Lịch sử" tab, history of a SKU, product detail). */
    public record MovementRow(Integer movementId, LocalDateTime createdAt, String type, String typeLabel, int changeQty,
                              int qtyAfter, String reason, Integer variantId, String sku, String size, String color,
                              Long productId, String productCode, String productName, Integer invoiceId,
                              String invoiceCode, Integer documentId, String documentCode, Integer createdByAccountId,
                              String createdByName) {

        public MovementRow withCreatedByName(String name) {
            return new MovementRow(movementId, createdAt, type, typeLabel, changeQty, qtyAfter, reason, variantId, sku,
                    size, color, productId, productCode, productName, invoiceId, invoiceCode, documentId, documentCode,
                    createdByAccountId, name);
        }
    }

    /** Somebody who changed stock, for the "người thực hiện" filter. */
    public record Actor(Integer accountId, String name) {
    }

    /**
     * A stock document in the "Phiếu xuất nhập" list. totalQuantity = sum of |change| of its lines; declaredQuantity = the
     * total a receipt was opened with (null when not declared).
     */
    public record DocumentSummary(Integer documentId, String documentCode, String documentType, String typeLabel,
                                  String supplierName, String note, int lineCount, int totalQuantity,
                                  Integer declaredQuantity, Integer createdByAccountId, String createdByName, LocalDateTime createdAt) {

        public DocumentSummary withCreatedByName(String name) {
            return new DocumentSummary(documentId, documentCode, documentType, typeLabel, supplierName, note, lineCount,
                    totalQuantity, declaredQuantity, createdByAccountId, name, createdAt);
        }
    }

    /** One SKU of a document: quantity before, change and quantity after. */
    public record DocumentLine(Integer movementId, Integer variantId, String sku, Long productId, String productCode,
                               String productName, String size, String color, int quantityBefore, int changeQty,
                               int qtyAfter, java.math.BigDecimal unitCost) {
    }

    public record DocumentDetail(DocumentSummary document, List<DocumentLine> lines) {
    }

    /**
     * New stock document. type: import (quantity received, > 0), export (quantity issued, > 0 and at most the stock,
     * note = reason, admin only) or dispose (quantity thrown away, > 0 and at most the stock, note = reason, admin only).
     */
    @Data
    public static class DocumentRequest {
        @NotBlank(message = "Vui lòng chọn loại phiếu")
        @Pattern(regexp = "^(import|export|dispose)$", message = "Loại phiếu phải là nhập hàng, xuất hàng hoặc xuất huỷ")
        private String type;

        @Size(max = 150, message = "Nhà cung cấp tối đa 150 ký tự")
        private String supplierName;

        /** Note of a receipt, required reason of an issue or a disposal. */
        @Size(max = 255, message = "Ghi chú tối đa 255 ký tự")
        private String note;

        /** Import only: "Tổng số lượng nhập". The quantities of the lines must add up to exactly this total. */
        @Min(value = 1, message = "Tổng số lượng nhập phải lớn hơn 0")
        private Integer declaredQuantity;

        @NotEmpty(message = "Phiếu cần ít nhất một sản phẩm")
        @Size(max = 200, message = "Một phiếu tối đa 200 dòng")
        @Valid
        private List<DocumentLineRequest> lines = new ArrayList<>();
    }

    @Data
    public static class DocumentLineRequest {
        @NotNull(message = "Vui lòng chọn sản phẩm")
        private Integer variantId;

        /** Quantity moved (> 0, checked by the service). */
        @NotNull(message = "Vui lòng nhập số lượng")
        @Min(value = 0, message = "Số lượng không được âm")
        @Max(value = 100000, message = "Số lượng tối đa 100.000")
        private Integer quantity;

        /** import only (required): purchase price of one unit (giá nhập); the variant cost becomes the average. */
        @DecimalMin(value = "0", inclusive = false, message = "Giá nhập phải lớn hơn 0")
        @Digits(integer = 13, fraction = 2, message = "Giá nhập không hợp lệ")
        private java.math.BigDecimal unitCost;
    }

    /** "Nhập hàng" of one SKU from the stock list (a one-line receipt). */
    @Data
    public static class ImportRequest {
        @NotNull(message = "Vui lòng chọn sản phẩm")
        private Integer variantId;

        @NotNull(message = "Vui lòng nhập số lượng")
        @Min(value = 1, message = "Số lượng nhập phải lớn hơn 0")
        @Max(value = 100000, message = "Số lượng nhập tối đa 100.000")
        private Integer quantity;

        @NotNull(message = "Vui lòng nhập giá nhập")
        @DecimalMin(value = "0", inclusive = false, message = "Giá nhập phải lớn hơn 0")
        @Digits(integer = 13, fraction = 2, message = "Giá nhập không hợp lệ")
        private java.math.BigDecimal unitCost;

        @Size(max = 255, message = "Ghi chú tối đa 255 ký tự")
        private String reason;

        @Size(max = 50, message = "Vị trí kệ tối đa 50 ký tự")
        private String shelfLocation;
    }
}
