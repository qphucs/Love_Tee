package com.lovetee.pos.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Requests and responses of the counter (/api/v1/pos/**). */
public final class PosDtos {

    private PosDtos() {
    }

    // ---------------------------------------------------------------- shifts

    @Data
    public static class OpenShiftRequest {
        @NotNull(message = "Vui lòng nhập tiền mặt đầu ca")
        @DecimalMin(value = "0", message = "Tiền mặt đầu ca không được âm")
        @DecimalMax(value = "1000000000", message = "Tiền mặt đầu ca quá lớn")
        private BigDecimal initialCash;
    }

    @Data
    public static class CloseShiftRequest {
        @NotNull(message = "Vui lòng nhập tiền mặt thực tế")
        @DecimalMin(value = "0", message = "Tiền mặt thực tế không được âm")
        @DecimalMax(value = "1000000000", message = "Tiền mặt thực tế quá lớn")
        private BigDecimal actualCash;

        @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự")
        private String note;
    }

    /**
     * expectedCash = initialCash + cash taken - cash given back for returns in the shift (up to now while open). difference = actual - expected
     * (closed shifts). payments: successful amounts per method (cash, bank_transfer, card_pos).
     */
    public record ShiftView(Integer shiftId, Integer staffId, String staffName,
                            LocalDateTime openedAt, LocalDateTime closedAt, BigDecimal initialCash, BigDecimal cashSales, BigDecimal cashRefunds,
                            BigDecimal expectedCash, BigDecimal actualCash, BigDecimal difference, long invoiceCount,
                            BigDecimal totalSales, Map<String, BigDecimal> payments, String note, boolean open) {
    }

    // ---------------------------------------------------------------- catalogue

    /** stock: on hand (the counter sells it); reserved: held by online orders waiting for confirmation. */
    public record PosVariant(Integer variantId, String sku, String barcode, String size, String color, BigDecimal price,
                             int stock, int reserved) {
    }

    public record PosProduct(Long productId, String productName, String thumbnailUrl, BigDecimal minPrice,
                             BigDecimal maxPrice, int totalStock, List<PosVariant> variants) {
    }

    // ---------------------------------------------------------------- order

    @Data
    public static class OrderItem {
        @NotNull(message = "Thiếu sản phẩm")
        private Integer variantId;

        @NotNull(message = "Thiếu số lượng")
        @Min(value = 1, message = "Số lượng phải lớn hơn 0")
        @Max(value = 999, message = "Số lượng tối đa 999")
        private Integer quantity;
    }

    @Data
    public static class PaymentLine {
        /** cash | bank_transfer | card_pos */
        @NotBlank(message = "Vui lòng chọn phương thức thanh toán")
        private String method;

        @NotNull(message = "Vui lòng nhập số tiền")
        @DecimalMin(value = "0.01", message = "Số tiền phải lớn hơn 0")
        private BigDecimal amount;

        /** Cash only: money handed over by the customer (>= amount); the change is computed. */
        private BigDecimal cashGiven;

        @Size(max = 255, message = "Ghi chú thanh toán tối đa 255 ký tự")
        private String note;

        /** bank_transfer paid by the counter QR (pos_transfer_requests): must be paid, of this amount, not used yet. */
        private Integer transferId;
    }

    /**
     * Cart of the counter. customerId: null = "Khách lẻ" (vouchers need a customer). payments: only to check out.
     * confirmReserved: the seller confirmed selling goods held by pending online orders (see Quote.reservedWarnings).
     */
    @Data
    public static class OrderRequest {
        private Long customerId;

        @NotEmpty(message = "Giỏ hàng đang trống")
        @Size(max = 100, message = "Tối đa 100 dòng sản phẩm")
        private List<@Valid OrderItem> items = new ArrayList<>();

        private List<String> voucherCodes = new ArrayList<>();

        private List<@Valid PaymentLine> payments = new ArrayList<>();

        @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự")
        private String note;

        private boolean confirmReserved;
    }

    public record QuoteLine(Integer variantId, String sku, String productName, String size, String color,
                            BigDecimal unitPrice, int quantity, BigDecimal lineTotal, int stock, int reserved) {
    }

    /**
     * A line that leaves less stock than the online orders waiting for confirmation hold (stock - quantity < reserved):
     * the counter may sell it only after the seller confirms (those orders may then be short when confirmed).
     */
    public record ReservedWarning(Integer variantId, String sku, String productName, String size, String color,
                                  int stock, int reserved, int quantity) {

        public String message() {
            return String.format("%s (%s / %s): tồn %d, đang giữ cho đơn online %d, bán %d sẽ còn %d", sku, size, color,
                    stock, reserved, quantity, stock - quantity);
        }
    }

    public record QuoteVoucher(String code, String discountType, BigDecimal discountAmount) {
    }

    public record QuoteRejected(String code, String message) {
    }

    /** Prices and vouchers computed by the backend (the counter never sends prices). */
    public record Quote(List<QuoteLine> lines, BigDecimal subtotal, BigDecimal discount, BigDecimal total,
                        List<QuoteVoucher> appliedVouchers, List<QuoteRejected> rejectedVouchers, Long customerId,
                        String customerName, String customerPhone, List<ReservedWarning> reservedWarnings) {
    }
}
