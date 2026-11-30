package com.lovetee.review;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.Paging;
import com.lovetee.review.ReviewDtos.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;

/**
 * Đánh giá sản phẩm. Only a customer who bought the product can review it: the invoice is theirs and completed
 * (an online order delivered, or a counter sale with the customer chosen). One review per product of an invoice
 * (UQ_reviews_customer_invoice_product); the customer may change its stars and comment later. The shop can hide a
 * review (is_approved = 0): a hidden review is not shown nor counted in the average, nothing is deleted.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class ReviewService {

    static final String COMPLETED = "completed";

    private final ReviewQuery query;

    // ---------------------------------------------------------------- product page (public)

    @Transactional(readOnly = true)
    public ReviewSummary summary(int productId) {
        Map<Integer, Long> byStar = query.countByStar(productId);
        long count = byStar.values().stream().mapToLong(Long::longValue).sum();
        long points = byStar.entrySet().stream().mapToLong(entry -> entry.getKey() * entry.getValue()).sum();
        BigDecimal average = count == 0 ? null
                : BigDecimal.valueOf(points).divide(BigDecimal.valueOf(count), 1, RoundingMode.HALF_UP);
        return new ReviewSummary(productId, average, count, byStar);
    }

    /** Visible reviews of a product, newest first; rating (1..5) filters one star, null = all. */
    @Transactional(readOnly = true)
    public PageResponse<ReviewView> reviews(int productId, Integer rating, int page, int size) {
        if (rating != null && (rating < 1 || rating > 5)) {
            throw new BadRequestException("Số sao từ 1 đến 5");
        }
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        List<ReviewView> items = query.visible(productId, rating, pageIndex * pageSize, pageSize).stream()
                .map(row -> new ReviewView(row.reviewId(), row.rating(), row.comment(), maskName(row.customerName()),
                        row.bought(), row.createdAt()))
                .toList();
        return PageResponse.of(items, pageIndex, pageSize, query.countVisible(productId, rating));
    }

    // ---------------------------------------------------------------- my invoices (customer)

    /** The products of one of my invoices with my review of each (reviewable only when the invoice is completed). */
    @Transactional(readOnly = true)
    public List<MyReviewItem> myInvoiceProducts(int customerId, int invoiceId) {
        ReviewQuery.InvoiceOwner invoice = ownInvoice(customerId, invoiceId);
        return query.productsOf(invoiceId, customerId, COMPLETED.equals(invoice.status()));
    }

    /** Creates or changes my review of a product of one of my completed invoices. */
    public MyReviewItem review(int customerId, int invoiceId, int productId, ReviewRequest request) {
        ReviewQuery.InvoiceOwner invoice = ownInvoice(customerId, invoiceId);
        if (!COMPLETED.equals(invoice.status())) {
            throw new ConflictException("Chỉ đánh giá được khi đơn hàng đã hoàn thành");
        }
        if (!query.invoiceHasProduct(invoiceId, productId)) {
            throw new BadRequestException("Sản phẩm này không có trong đơn hàng");
        }
        String comment = request.getComment() == null || request.getComment().isBlank() ? null : request.getComment().trim();
        try {
            query.upsert(customerId, invoiceId, productId, request.getRating(), comment);
        } catch (DuplicateKeyException e) {
            // the same review sent twice at once: the first one is kept
            throw new ConflictException("Đánh giá đang được lưu, vui lòng tải lại trang");
        }
        log.info("Customer {} reviewed product {} of invoice {}: {} stars", customerId, productId, invoiceId, request.getRating());
        return query.productsOf(invoiceId, customerId, true).stream()
                .filter(item -> item.productId() == productId).findFirst().orElseThrow();
    }

    /** Another customer's invoice is answered like a missing one. */
    private ReviewQuery.InvoiceOwner ownInvoice(int customerId, int invoiceId) {
        return query.invoice(invoiceId)
                .filter(invoice -> invoice.customerId() != null && invoice.customerId() == customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng #" + invoiceId));
    }

    // ---------------------------------------------------------------- admin

    @Transactional(readOnly = true)
    public PageResponse<AdminReviewRow> adminList(Integer rating, Boolean visible, String keyword, int page, int size) {
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        return PageResponse.of(query.adminList(rating, visible, keyword, pageIndex * pageSize, pageSize), pageIndex,
                pageSize, query.adminCount(rating, visible, keyword));
    }

    public void setVisible(int reviewId, boolean visible) {
        if (!query.setVisible(reviewId, visible)) {
            throw new ResourceNotFoundException("Không tìm thấy đánh giá #" + reviewId);
        }
        log.info("Review {} {}", reviewId, visible ? "shown" : "hidden");
    }

    /**
     * Name shown on the product page: "Nguyễn Văn An" → "Ng*** A.", "Linh" → "Li***" (the full name stays private).
     */
    static String maskName(String fullName) {
        if (fullName == null || fullName.isBlank()) {
            return "Khách hàng";
        }
        String[] words = fullName.trim().split("\\s+");
        String first = words[0];
        String masked = first.substring(0, Math.min(2, first.length())) + "***";
        if (words.length > 1) {
            masked += " " + words[words.length - 1].substring(0, 1).toUpperCase() + ".";
        }
        return masked;
    }
}
