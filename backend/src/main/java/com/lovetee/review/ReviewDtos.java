package com.lovetee.review;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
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

        /** Ảnh đã gửi trước đó mà khách gỡ ra khi sửa đánh giá. */
        @Size(max = 10, message = "Danh sách ảnh gỡ không hợp lệ")
        private List<Integer> removeImageIds = new ArrayList<>();
    }

    /** An image of a review on the product page or the admin list. hidden = the shop hid it (admin / author only). */
    public record ReviewImage(Integer imageId, String url, boolean hidden) {
    }

    /**
     * A review shown on the product page: the reviewer's name is masked, bought = sizes / colours bought,
     * edited = changed after it was sent; images = its visible images only.
     */
    public record ReviewView(Integer reviewId, int rating, String comment, String reviewerName, String bought,
                             LocalDateTime createdAt, boolean edited, List<ReviewImage> images) {
    }

    /**
     * Visible reviews of a product: average (1 decimal, null when none), count, count per star (5..1),
     * withImages = visible reviews that have at least one visible image.
     */
    public record ReviewSummary(Integer productId, BigDecimal average, long count, Map<Integer, Long> byStar,
                                long withImages) {
    }

    /**
     * A product of one of my invoices. canReview = I can write or change its review now; otherwise blockedReason says
     * why (order not completed, everything returned, more than 30 days since the review was sent). Review fields are
     * null until reviewed. hidden = the shop hid the review (it stays visible to its author); editableUntil = last
     * moment the review can be changed; images = my images, those hidden by the shop marked hidden.
     */
    public record MyReviewItem(Integer productId, String productName, String bought, boolean canReview,
                               String blockedReason, Integer reviewId, Integer rating, String comment, Boolean hidden,
                               LocalDateTime createdAt, LocalDateTime updatedAt, LocalDateTime editableUntil,
                               List<ReviewImage> images) {
    }

    /** Admin list. visible = is_approved; images = every image still attached, hidden ones marked. */
    public record AdminReviewRow(Integer reviewId, Integer productId, String productName, Integer customerId,
                                 String customerName, Integer invoiceId, String invoiceCode, int rating,
                                 String comment, boolean visible, LocalDateTime createdAt, LocalDateTime updatedAt,
                                 List<ReviewImage> images) {
    }
}
