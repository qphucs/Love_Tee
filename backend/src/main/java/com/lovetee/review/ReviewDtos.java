package com.lovetee.review;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Map;

/** Product reviews (table reviews): one review per customer, invoice and product, by customers who bought it. */
public final class ReviewDtos {

    private ReviewDtos() {
    }

    @Data
    public static class ReviewRequest {
        @NotNull(message = "Vui lòng chọn số sao")
        @Min(value = 1, message = "Số sao từ 1 đến 5")
        @Max(value = 5, message = "Số sao từ 1 đến 5")
        private Integer rating;

        @Size(max = 1000, message = "Nhận xét tối đa 1000 ký tự")
        private String comment;
    }

    /** A review shown on the product page: the reviewer's name is masked, bought = sizes / colours bought. */
    public record ReviewView(Integer reviewId, int rating, String comment, String reviewerName, String bought,
                             LocalDateTime createdAt) {
    }

    /** Visible reviews of a product: average (1 decimal, null when none), count, count per star (5..1). */
    public record ReviewSummary(Integer productId, BigDecimal average, long count, Map<Integer, Long> byStar) {
    }

    /**
     * A product of one of my invoices: canReview = the invoice is completed; review fields are null until reviewed.
     * hidden = the shop hid the review (it stays visible to its author).
     */
    public record MyReviewItem(Integer productId, String productName, String bought, boolean canReview,
                               Integer reviewId, Integer rating, String comment, Boolean hidden,
                               LocalDateTime createdAt) {
    }

    /** Admin list. visible = is_approved. */
    public record AdminReviewRow(Integer reviewId, Integer productId, String productName, Integer customerId,
                                 String customerName, Integer invoiceId, String invoiceCode, int rating,
                                 String comment, boolean visible, LocalDateTime createdAt) {
    }
}
