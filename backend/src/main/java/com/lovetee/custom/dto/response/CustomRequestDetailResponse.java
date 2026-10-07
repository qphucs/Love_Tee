package com.lovetee.custom.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** GET /custom-requests/{id} — shared by customers and staff (customer block only for staff). */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CustomRequestDetailResponse {
    private Long customRequestId;
    private String requestCode;
    private String status;
    private String statusLabel;
    private String customerNote;
    private String staffNote;
    private BigDecimal estimatedFee;
    private BigDecimal extraFee;
    /** true once staff approved and quoted a final fee. */
    private Boolean isQuoted;
    private LocalDateTime approvedAt;
    private LocalDateTime quoteExpiresAt;
    private Integer revisionCount;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    private ProductInfo product;
    private List<Item> items;
    private CoupleInfo couple;
    /** Only for staff. */
    private CustomerInfo customer;
    private HandledBy handledBy;
    private InvoiceInfo invoice;

    /** Price of the shirts. */
    private BigDecimal goodsTotal;
    /** goodsTotal + (extraFee when quoted, otherwise estimatedFee). */
    private BigDecimal estimatedTotal;

    /**
     * Actions the current user may perform now, computed by the backend:
     * customer: EDIT, RESUBMIT, CANCEL, CREATE_INVOICE; staff: START_REVIEW, APPROVE, REQUEST_REVISION,
     * REJECT, START_PRINTING, COMPLETE. The UI shows buttons from this list only.
     */
    private List<String> allowedActions;
    /** For admin/manager on an approved request that cannot be printed yet: why (shown as a tooltip). */
    private String printingBlockedReason;

    public record ProductInfo(Long productId, String productName, String thumbnailUrl) {
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Item {
        private Long itemId;
        private Integer displayOrder;
        private String wearerLabel;
        private Variant variant;
        private String customType;
        private String customTypeLabel;
        private String placement;
        private String placementLabel;
        private String textContent;
        private String fontStyle;
        private String textColor;
        private String imageUrl;
        private String previewUrl;
        private BigDecimal estimatedItemFee;
    }

    public record Variant(Long variantId, String sku, String size, String color, String gender,
                          BigDecimal unitPrice, Integer stockQuantity, Boolean inStock, Boolean isActive) {
    }

    public record CoupleInfo(Integer coupleId, String coupleName, LocalDate anniversaryDate) {
    }

    public record CustomerInfo(Long customerId, String fullName, String phone, String email) {
    }

    public record HandledBy(Integer accountId, String fullName) {
    }

    public record InvoiceInfo(Long invoiceId, String invoiceCode, String invoiceStatus, String invoiceStatusLabel,
                              String paymentStatus, Boolean inEffect) {
    }
}
