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
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Đánh giá sản phẩm. Only a customer who bought the product can review it: the invoice is theirs and completed
 * (an online order delivered, or a counter sale with the customer chosen) and not every unit of it was returned.
 * One review per product of an invoice (UQ_reviews_customer_invoice_product), with up to 5 images. The customer may
 * change its stars, comment and images for 30 days after sending it. The shop can hide a review (is_approved = 0) or
 * one of its images: hidden content is not shown on the product page nor counted, nothing is deleted.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class ReviewService {

    static final String COMPLETED = "completed";
    public static final int MAX_IMAGES = 5;
    public static final int EDIT_DAYS = 30;

    private final ReviewQuery query;
    private final ReviewImageStorage imageStorage;
    private final Clock clock;

    // ---------------------------------------------------------------- product page (public)

    @Transactional(readOnly = true)
    public ReviewSummary summary(int productId) {
        Map<Integer, Long> byStar = query.countByStar(productId);
        long count = byStar.values().stream().mapToLong(Long::longValue).sum();
        long points = byStar.entrySet().stream().mapToLong(entry -> entry.getKey() * entry.getValue()).sum();
        BigDecimal average = count == 0 ? null
                : BigDecimal.valueOf(points).divide(BigDecimal.valueOf(count), 1, RoundingMode.HALF_UP);
        return new ReviewSummary(productId, average, count, byStar, count == 0 ? 0 : query.countWithImages(productId));
    }

    /** Visible reviews of a product, newest first; rating (1..5) filters one star, withImages = only those with images. */
    @Transactional(readOnly = true)
    public PageResponse<ReviewView> reviews(int productId, Integer rating, boolean withImages, int page, int size) {
        if (rating != null && (rating < 1 || rating > 5)) {
            throw new BadRequestException("Số sao từ 1 đến 5");
        }
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        List<ReviewQuery.Row> rows = query.visible(productId, rating, withImages, pageIndex * pageSize, pageSize);
        Map<Integer, List<ReviewImage>> images = query.images(rows.stream().map(ReviewQuery.Row::reviewId).toList(), false);
        List<ReviewView> items = rows.stream()
                .map(row -> new ReviewView(row.reviewId(), row.rating(), row.comment(), maskName(row.customerName()),
                        row.bought(), row.createdAt(), row.updatedAt() != null,
                        images.getOrDefault(row.reviewId(), List.of())))
                .toList();
        return PageResponse.of(items, pageIndex, pageSize, query.countVisible(productId, rating, withImages));
    }

    // ---------------------------------------------------------------- my invoices (customer)

    /** The products of one of my invoices with my review of each and whether I can write / change it now. */
    @Transactional(readOnly = true)
    public List<MyReviewItem> myInvoiceProducts(int customerId, int invoiceId) {
        ReviewQuery.InvoiceOwner invoice = ownInvoice(customerId, invoiceId);
        List<ReviewQuery.ProductRow> rows = query.productsOf(invoiceId, customerId);
        Map<Integer, List<ReviewImage>> images = query.images(
                rows.stream().map(ReviewQuery.ProductRow::reviewId).filter(id -> id != null).toList(), true);
        return rows.stream().map(row -> item(invoice, row,
                row.reviewId() == null ? List.of() : images.getOrDefault(row.reviewId(), List.of()))).toList();
    }

    /**
     * Creates or changes my review of a product of one of my completed invoices: stars, comment, images I remove
     * (removeImageIds) and new images (at most 5 attached in all).
     */
    public MyReviewItem review(int customerId, int invoiceId, int productId, ReviewRequest request, List<MultipartFile> files) {
        ReviewQuery.InvoiceOwner invoice = ownInvoice(customerId, invoiceId);
        ReviewQuery.ProductRow product = query.productOf(invoiceId, customerId, productId)
                .orElseThrow(() -> new BadRequestException("Sản phẩm này không có trong đơn hàng"));
        String blocked = blockedReason(invoice, product);
        if (blocked != null) {
            throw new ConflictException(blocked);
        }
        List<MultipartFile> newImages = files == null ? List.of()
                : files.stream().filter(file -> file != null && !file.isEmpty()).toList();
        Set<Integer> remove = new HashSet<>(request.getRemoveImageIds() == null ? List.of() : request.getRemoveImageIds());
        List<Integer> current = product.reviewId() == null ? List.of() : query.activeImageIds(product.reviewId());
        if (!current.containsAll(remove)) {
            throw new BadRequestException("Ảnh cần gỡ không thuộc đánh giá này");
        }
        if (current.size() - remove.size() + newImages.size() > MAX_IMAGES) {
            throw new BadRequestException("Mỗi đánh giá tối đa " + MAX_IMAGES + " ảnh");
        }

        LocalDateTime now = LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
        String comment = request.getComment() == null || request.getComment().isBlank() ? null : request.getComment().trim();
        int reviewId;
        if (product.reviewId() == null) {
            try {
                reviewId = query.insert(customerId, invoiceId, productId, request.getRating(), comment, now);
            } catch (DuplicateKeyException e) {
                // the same review sent twice at once: the first one is kept
                throw new ConflictException("Đánh giá đang được lưu, vui lòng tải lại trang");
            }
        } else {
            reviewId = product.reviewId();
            query.update(reviewId, request.getRating(), comment, now);
            query.removeImages(reviewId, remove, now);
        }
        for (int i = 0; i < newImages.size(); i++) {
            query.addImage(reviewId, imageStorage.store(newImages.get(i), i + 1), now);
        }
        log.info("Customer {} reviewed product {} of invoice {}: {} stars, +{} / -{} images", customerId, productId,
                invoiceId, request.getRating(), newImages.size(), remove.size());
        ReviewQuery.ProductRow saved = query.productOf(invoiceId, customerId, productId).orElseThrow();
        return item(invoice, saved, query.images(List.of(reviewId), true).getOrDefault(reviewId, List.of()));
    }

    /** Why the product cannot be reviewed (or its review changed) now, null when it can. */
    private String blockedReason(ReviewQuery.InvoiceOwner invoice, ReviewQuery.ProductRow product) {
        if (!COMPLETED.equals(invoice.status())) {
            return "Chỉ đánh giá được khi đơn hàng đã hoàn thành";
        }
        if (product.returnedQuantity() >= product.boughtQuantity()) {
            return "Sản phẩm đã được trả lại nên không đánh giá được";
        }
        if (product.reviewId() != null && LocalDateTime.now(clock).isAfter(editableUntil(product))) {
            return "Đã quá " + EDIT_DAYS + " ngày kể từ lúc gửi nên không sửa được đánh giá";
        }
        return null;
    }

    private static LocalDateTime editableUntil(ReviewQuery.ProductRow product) {
        return product.createdAt() == null ? null : product.createdAt().plusDays(EDIT_DAYS);
    }

    private MyReviewItem item(ReviewQuery.InvoiceOwner invoice, ReviewQuery.ProductRow row, List<ReviewImage> images) {
        String blocked = blockedReason(invoice, row);
        return new MyReviewItem(row.productId(), row.productName(), row.bought(), blocked == null, blocked,
                row.reviewId(), row.rating(), row.comment(), row.hidden(), row.createdAt(), row.updatedAt(),
                row.reviewId() == null ? null : editableUntil(row), images);
    }

    /** Another customer's invoice is answered like a missing one. */
    private ReviewQuery.InvoiceOwner ownInvoice(int customerId, int invoiceId) {
        return query.invoice(invoiceId)
                .filter(invoice -> invoice.customerId() != null && invoice.customerId() == customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng #" + invoiceId));
    }

    // ---------------------------------------------------------------- admin

    @Transactional(readOnly = true)
    public PageResponse<AdminReviewRow> adminList(Integer rating, Boolean visible, boolean withImages, String keyword,
                                                  int page, int size) {
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        List<AdminReviewRow> rows = query.adminList(rating, visible, withImages, keyword, pageIndex * pageSize, pageSize);
        Map<Integer, List<ReviewImage>> images = query.images(rows.stream().map(AdminReviewRow::reviewId).toList(), true);
        List<AdminReviewRow> items = rows.stream().map(row -> new AdminReviewRow(row.reviewId(), row.productId(),
                row.productName(), row.customerId(), row.customerName(), row.invoiceId(), row.invoiceCode(), row.rating(),
                row.comment(), row.visible(), row.createdAt(), row.updatedAt(),
                images.getOrDefault(row.reviewId(), List.of()))).toList();
        return PageResponse.of(items, pageIndex, pageSize, query.adminCount(rating, visible, withImages, keyword));
    }

    public void setVisible(int reviewId, boolean visible) {
        if (!query.setVisible(reviewId, visible)) {
            throw new ResourceNotFoundException("Không tìm thấy đánh giá #" + reviewId);
        }
        log.info("Review {} {}", reviewId, visible ? "shown" : "hidden");
    }

    /** The shop hides an image breaking the rules (or shows it again) without hiding the whole review. */
    public void setImageHidden(int imageId, boolean hidden, Integer accountId) {
        LocalDateTime now = LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
        if (!query.setImageHidden(imageId, hidden, accountId, now)) {
            throw new ResourceNotFoundException("Không tìm thấy ảnh đánh giá #" + imageId);
        }
        log.info("Review image {} {} by account {}", imageId, hidden ? "hidden" : "shown", accountId);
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
