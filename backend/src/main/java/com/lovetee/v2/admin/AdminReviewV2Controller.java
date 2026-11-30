package com.lovetee.v2.admin;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.review.ReviewDtos.AdminReviewRow;
import com.lovetee.review.ReviewService;
import com.lovetee.v2.common.V2Page;
import com.lovetee.v2.common.V2Paging;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/** Đánh giá sản phẩm (admin): every review, hide one that is not suitable or show it again. Nothing is deleted. */
@Tag(name = ApiDocGroups.ADMIN_PRODUCT, description = ApiDocGroups.ADMIN_PRODUCT_DESC)
@RestController
@RequestMapping(ApiVersion.V2 + "/admin/reviews")
@RequiredArgsConstructor
public class AdminReviewV2Controller {

    private final ReviewService reviewService;

    @Operation(summary = "Danh sách đánh giá",
            description = "Mới nhất trước. rating 1..5, visible true|false, keyword: tên sản phẩm, tên khách, mã hoá đơn, nội dung.")
    @GetMapping
    public V2Page<AdminReviewRow> list(@RequestParam(required = false) Integer rating,
                                       @RequestParam(required = false) Boolean visible,
                                       @RequestParam(required = false) String keyword,
                                       @RequestParam(defaultValue = "0") int page,
                                       @RequestParam(defaultValue = "10") int size) {
        V2Paging paging = V2Paging.of(page, size);
        return V2Page.of(reviewService.adminList(rating, visible, keyword, paging.page(), paging.size()));
    }

    @Operation(summary = "Ẩn đánh giá", description = "Không hiện trên trang sản phẩm, không tính vào điểm trung bình.")
    @PostMapping("/{reviewId}/actions/hide")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void hide(@PathVariable int reviewId) {
        reviewService.setVisible(reviewId, false);
    }

    @Operation(summary = "Hiện lại đánh giá")
    @PostMapping("/{reviewId}/actions/show")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void show(@PathVariable int reviewId) {
        reviewService.setVisible(reviewId, true);
    }
}
