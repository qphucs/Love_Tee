package com.lovetee.promotion.controller;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.promotion.dto.AdminPromotionResponse;
import com.lovetee.promotion.dto.PromotionStatusRequest;
import com.lovetee.promotion.dto.PromotionUpsertRequest;
import com.lovetee.promotion.service.AdminPromotionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** "Chương trình giảm giá" (admin only): percentage off a set of products during a window, before vouchers. */
@Tag(name = ApiDocGroups.ADMIN_PROMOTION, description = ApiDocGroups.ADMIN_PROMOTION_DESC)
@RestController
@RequestMapping("/api/v1/admin/promotions")
@RequiredArgsConstructor
public class AdminPromotionController {

    private final AdminPromotionService adminPromotionService;

    @Operation(summary = "Danh sách chương trình giảm giá",
            description = "keyword: tên hoặc mã KM; state: upcoming | running | ended | off. Mới bắt đầu trước.")
    @GetMapping
    public ApiResponse<PageResponse<AdminPromotionResponse>> getPromotions(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String state,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminPromotionService.search(keyword, state, page, size));
    }

    @Operation(summary = "Chương trình của một sản phẩm",
            description = "Các chương trình chưa kết thúc có chứa sản phẩm (hiện trong form sản phẩm).")
    @GetMapping("/by-product/{productId}")
    public ApiResponse<List<AdminPromotionResponse>> getPromotionsOfProduct(@PathVariable Long productId) {
        return ApiResponse.success(adminPromotionService.ofProduct(productId));
    }

    @Operation(summary = "Chi tiết chương trình giảm giá",
            description = "Kèm danh sách sản phẩm với giá gốc và giá sau giảm (trước voucher).")
    @GetMapping("/{promotionId}")
    public ApiResponse<AdminPromotionResponse> getPromotion(@PathVariable Integer promotionId) {
        return ApiResponse.success(adminPromotionService.get(promotionId));
    }

    @Operation(summary = "Tạo chương trình giảm giá",
            description = "Giảm 1–90%, kết thúc sau bắt đầu và ở tương lai, ít nhất 1 sản phẩm. 409 khi sản phẩm đã ở chương trình đang bật trùng thời gian.")
    @PostMapping
    public ApiResponse<AdminPromotionResponse> createPromotion(@Valid @RequestBody PromotionUpsertRequest request) {
        AdminPromotionResponse promotion = adminPromotionService.create(request);
        return new ApiResponse<>(true, "Đã tạo chương trình " + promotion.code(), promotion);
    }

    @Operation(summary = "Sửa chương trình giảm giá",
            description = "Đã kết thúc: không sửa được. Đang diễn ra: không đổi % và thời gian bắt đầu (409).")
    @PutMapping("/{promotionId}")
    public ApiResponse<AdminPromotionResponse> updatePromotion(@PathVariable Integer promotionId,
                                                               @Valid @RequestBody PromotionUpsertRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật chương trình", adminPromotionService.update(promotionId, request));
    }

    @Operation(summary = "Bật / tắt chương trình giảm giá",
            description = "Bật lại: 409 khi đã kết thúc hoặc trùng thời gian với chương trình khác của cùng sản phẩm.")
    @PutMapping("/{promotionId}/status")
    public ApiResponse<AdminPromotionResponse> updatePromotionStatus(@PathVariable Integer promotionId,
                                                                     @Valid @RequestBody PromotionStatusRequest request) {
        AdminPromotionResponse promotion = adminPromotionService.setStatus(promotionId, request.getIsActive());
        return new ApiResponse<>(true, request.getIsActive() ? "Đã bật chương trình" : "Đã tắt chương trình", promotion);
    }

    @Operation(summary = "Xoá chương trình giảm giá",
            description = "Chỉ chương trình chưa bắt đầu; chương trình khác hãy tắt (409).")
    @DeleteMapping("/{promotionId}")
    public ApiResponse<Void> deletePromotion(@PathVariable Integer promotionId) {
        adminPromotionService.delete(promotionId);
        return new ApiResponse<>(true, "Đã xoá chương trình", null);
    }
}
