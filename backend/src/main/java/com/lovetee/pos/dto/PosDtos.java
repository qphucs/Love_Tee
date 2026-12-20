package com.lovetee.pos.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.Data;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/** Requests and responses of the counter (/api/v1/pos/**). */
public final class PosDtos {

    private PosDtos() {
    }

    // ---------------------------------------------------------------- catalogue

    /**
     * stock: on hand (the counter sells it); reserved: held by online orders waiting for confirmation.
     * price: one shirt bought on its own now (sale applied); originalPrice: without sale.
     */
    public record PosVariant(Integer variantId, String sku, String size, String color, BigDecimal price,
                             int stock, int reserved, BigDecimal originalPrice, String imageUrl) {
    }

    /** allowPair: also sold as a pair; pairPrice / pairOriginalPrice: cheapest pair now and its original price. */
    public record PosProduct(Long productId, String productName, String thumbnailUrl, BigDecimal minPrice,
                             BigDecimal maxPrice, int totalStock, List<PosVariant> variants, boolean allowPair,
                             BigDecimal pairPrice, BigDecimal pairOriginalPrice) {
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

    /** "Áo cặp" at the counter: two shirts of one product (the same variant twice allowed); quantity = pairs. */
    @Data
    public static class OrderPair {
        @NotNull(message = "Thiếu áo 1 của cặp")
        private Integer firstVariantId;

        @NotNull(message = "Thiếu áo 2 của cặp")
        private Integer secondVariantId;

        @NotNull(message = "Thiếu số cặp")
        @Min(value = 1, message = "Số cặp phải lớn hơn 0")
        @Max(value = 499, message = "Số cặp tối đa 499")
        private Integer quantity;
    }

    @Data
    public static class PaymentLine {
        /** cash | bank_transfer (card_pos is refused for new invoices) */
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
     * confirmReserved: ignored (the counter always sells first); kept so older clients still work.
     */
    /** A counter sale held for 30 minutes (hold key = the tab's id). Expired → payment refused until extended. */
    public record SaleHoldResponse(String holdKey, java.time.LocalDateTime createdAt, java.time.LocalDateTime expiresAt,
                                   int extendedCount, boolean expired) {
    }

    @Data
    public static class OrderRequest {
        private Long customerId;

        /** The tab's id: its 30-minute hold is checked before paying (null = not checked, older clients). */
        @Size(max = 64, message = "Mã đơn tại quầy tối đa 64 ký tự")
        private String holdKey;

        /** Shirts bought on their own (at least one item or one pair). */
        @Size(max = 100, message = "Tối đa 100 dòng sản phẩm")
        private List<@Valid OrderItem> items = new ArrayList<>();

        /** Pairs ("Áo cặp") at the pair price. */
        @Size(max = 50, message = "Tối đa 50 cặp áo")
        private List<@Valid OrderPair> pairs = new ArrayList<>();

        private List<String> voucherCodes = new ArrayList<>();

        private List<@Valid PaymentLine> payments = new ArrayList<>();

        @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự")
        private String note;

        private boolean confirmReserved;

        /** At least one shirt or one pair (400 "Giỏ hàng đang trống" otherwise). */
        @jakarta.validation.constraints.AssertTrue(message = "Giỏ hàng đang trống")
        public boolean isCartNotEmpty() {
            return (items != null && !items.isEmpty()) || (pairs != null && !pairs.isEmpty());
        }
    }

    /**
     * unitPrice: price of one unit now (sale price, or this shirt's share of the pair price); originalUnitPrice: without
     * discount. pairKey: "pair-N" for the two lines of the N-th pair of the request (null = bought on its own).
     */
    public record QuoteLine(Integer variantId, String sku, String productName, String size, String color,
                            BigDecimal unitPrice, int quantity, BigDecimal lineTotal, int stock, int reserved,
                            BigDecimal originalUnitPrice, String pairKey, BigDecimal pairPrice) {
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

    /** Gift handed over with the sale (gift voucher): 0 ₫, its stock leaves with the sale. */
    public record QuoteGift(String voucherCode, Integer variantId, String sku, String name, String imageUrl, int quantity) {
    }

    /** Prices and vouchers computed by the backend (the counter never sends prices). */
    public record Quote(List<QuoteLine> lines, BigDecimal subtotal, BigDecimal discount, BigDecimal total,
                        List<QuoteVoucher> appliedVouchers, List<QuoteRejected> rejectedVouchers, Long customerId,
                        String customerName, String customerPhone, List<ReservedWarning> reservedWarnings,
                        List<QuoteGift> gifts) {
    }
}
