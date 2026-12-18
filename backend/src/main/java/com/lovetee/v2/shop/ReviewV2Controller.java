package com.lovetee.v2.shop;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.review.ReviewDtos.MyReviewItem;
import com.lovetee.review.ReviewDtos.ReviewRequest;
import com.lovetee.review.ReviewDtos.ReviewSummary;
import com.lovetee.review.ReviewDtos.ReviewView;
import com.lovetee.review.ReviewService;
import com.lovetee.v2.common.V2Page;
import com.lovetee.v2.common.V2Paging;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

/**
 * Đánh giá sản phẩm. Public: the visible reviews of a product and their summary (GET /products/** is public).
 * Customer: the products of one of my invoices with my review, and writing / changing a review (/me/**).
 */
@Tag(name = ApiDocGroups.CATALOG, description = ApiDocGroups.CATALOG_DESC)
@RestController
@RequestMapping(ApiVersion.V2)
@RequiredArgsConstructor
public class ReviewV2Controller {

    private final ReviewService reviewService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Điểm đánh giá của sản phẩm",
            description = "Trung bình (1 chữ số thập phân, null khi chưa có), tổng số, số lượt theo từng sao. Không tính đánh giá bị ẩn.")
    @GetMapping("/products/{productId}/review-summary")
    public ReviewSummary summary(@PathVariable int productId) {
        return reviewService.summary(productId);
    }

    @Operation(summary = "Đánh giá của sản phẩm",
            description = "Mới nhất trước; rating (1..5) lọc theo số sao, withImages = chỉ đánh giá có ảnh. Tên người đánh giá đã che bớt; bought = size / màu đã mua.")
    @GetMapping("/products/{productId}/reviews")
    public V2Page<ReviewView> reviews(@PathVariable int productId,
                                      @RequestParam(required = false) Integer rating,
                                      @RequestParam(defaultValue = "false") boolean withImages,
                                      @RequestParam(defaultValue = "0") int page,
                                      @RequestParam(defaultValue = "5") int size) {
        V2Paging paging = V2Paging.of(page, size);
        return V2Page.of(reviewService.reviews(productId, rating, withImages, paging.page(), paging.size()));
    }

    @Operation(summary = "Sản phẩm trong đơn của tôi để đánh giá",
            description = "Mỗi sản phẩm một dòng kèm đánh giá của tôi (nếu có). canReview = viết / sửa được lúc này (không thì blockedReason nói lý do). Đơn của người khác → 404.")
    @GetMapping("/me/invoices/{invoiceId}/reviews")
    public List<MyReviewItem> myInvoiceReviews(@PathVariable int invoiceId) {
        return reviewService.myInvoiceProducts(customerId(), invoiceId);
    }

    @Operation(summary = "Đánh giá sản phẩm đã mua",
            description = "{ rating 1..5, comment? }. Tạo mới hoặc sửa đánh giá của sản phẩm trong đơn đã hoàn thành (409 khi đơn chưa hoàn thành).")
    @PutMapping(value = "/me/invoices/{invoiceId}/products/{productId}/review", consumes = MediaType.APPLICATION_JSON_VALUE)
    public MyReviewItem review(@PathVariable int invoiceId, @PathVariable int productId,
                               @Valid @RequestBody ReviewRequest request) {
        return reviewService.review(customerId(), invoiceId, productId, request, List.of());
    }

    @Operation(summary = "Đánh giá sản phẩm đã mua kèm ảnh",
            description = "multipart: data = { rating, comment?, removeImageIds? } (JSON), images = tối đa 5 ảnh JPG/PNG/WEBP, "
                    + "mỗi ảnh tối đa 5MB (tính cả ảnh đã gửi trước). Sửa được trong 30 ngày kể từ lúc gửi.")
    @PutMapping(value = "/me/invoices/{invoiceId}/products/{productId}/review", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public MyReviewItem reviewWithImages(@PathVariable int invoiceId, @PathVariable int productId,
                                         @Valid @RequestPart("data") ReviewRequest data,
                                         @RequestPart(value = "images", required = false) List<MultipartFile> images) {
        return reviewService.review(customerId(), invoiceId, productId, data, images);
    }

    private int customerId() {
        return securityUtils.getCurrentCustomerId().intValue();
    }
}
