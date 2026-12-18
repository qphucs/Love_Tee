package com.lovetee.v2.admin;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.review.ReviewDtos.AdminReviewRow;
import com.lovetee.review.ReviewService;
import com.lovetee.v2.common.V2Page;
import com.lovetee.v2.common.V2Paging;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/** Đánh giá sản phẩm (admin): every review, hide one that is not suitable (or one of its images) or show it again. Nothing is deleted. */
@Tag(name = ApiDocGroups.ADMIN_PRODUCT, description = ApiDocGroups.ADMIN_PRODUCT_DESC)
@RestController
@RequestMapping(ApiVersion.V2 + "/admin/reviews")
@RequiredArgsConstructor
public class AdminReviewV2Controller {

    private final ReviewService reviewService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Danh sách đánh giá",
            description = "Mới nhất trước. rating 1..5, visible true|false, withImages = chỉ đánh giá có ảnh, keyword: tên sản phẩm, tên khách, mã hoá đơn, nội dung.")
    @GetMapping
    public V2Page<AdminReviewRow> list(@RequestParam(required = false) Integer rating,
                                       @RequestParam(required = false) Boolean visible,
                                       @RequestParam(defaultValue = "false") boolean withImages,
                                       @RequestParam(required = false) String keyword,
                                       @RequestParam(defaultValue = "0") int page,
                                       @RequestParam(defaultValue = "10") int size) {
        V2Paging paging = V2Paging.of(page, size);
        return V2Page.of(reviewService.adminList(rating, visible, withImages, keyword, paging.page(), paging.size()));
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

    @Operation(summary = "Ẩn một ảnh của đánh giá", description = "Ảnh vi phạm không hiện trên trang sản phẩm; đánh giá vẫn hiện.")
    @PostMapping("/images/{imageId}/actions/hide")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void hideImage(@PathVariable int imageId) {
        reviewService.setImageHidden(imageId, true, securityUtils.getCurrentAccountId());
    }

    @Operation(summary = "Hiện lại một ảnh của đánh giá")
    @PostMapping("/images/{imageId}/actions/show")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void showImage(@PathVariable int imageId) {
        reviewService.setImageHidden(imageId, false, securityUtils.getCurrentAccountId());
    }
}
