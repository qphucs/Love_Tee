package com.lovetee.gift;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.gift.GiftDtos.GiftResponse;
import com.lovetee.gift.GiftDtos.GiftStatusRequest;
import com.lovetee.gift.GiftDtos.GiftUpsertRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** "Quà tặng" (admin only): the items handed over by gift vouchers, stocked with the normal receipts. */
@Tag(name = ApiDocGroups.ADMIN_GIFT, description = ApiDocGroups.ADMIN_GIFT_DESC)
@RestController
@RequestMapping("/api/v1/admin/gifts")
@RequiredArgsConstructor
public class AdminGiftController {

    private final AdminGiftService adminGiftService;

    @Operation(summary = "Danh sách quà tặng",
            description = "keyword: tên hoặc mã; status: active | inactive. Kèm tồn, đang giữ, giá vốn bình quân, tổng giá nhập (tồn × giá vốn) và voucher đang tặng.")
    @GetMapping
    public ApiResponse<PageResponse<GiftResponse>> getGifts(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminGiftService.search(keyword, status, page, size));
    }

    @Operation(summary = "Quà tặng đang bật", description = "Cho ô chọn quà của form voucher quà tặng.")
    @GetMapping("/options")
    public ApiResponse<List<GiftResponse>> getGiftOptions() {
        return ApiResponse.success(adminGiftService.options());
    }

    @Operation(summary = "Chi tiết quà tặng", description = "Quà kèm tồn kho và voucher đang tặng.")
    @GetMapping("/{productId}")
    public ApiResponse<GiftResponse> getGift(@PathVariable Long productId) {
        return ApiResponse.success(adminGiftService.get(productId));
    }

    @Operation(summary = "Tạo quà tặng",
            description = "Tên, ảnh, mô tả, cân nặng. Tự tạo 1 SKU giá 0 ₫; nhập kho bằng phiếu nhập như hàng thường.")
    @PostMapping
    public ApiResponse<GiftResponse> createGift(@Valid @RequestBody GiftUpsertRequest request) {
        GiftResponse gift = adminGiftService.create(request);
        return new ApiResponse<>(true, "Đã tạo quà tặng " + gift.productCode(), gift);
    }

    @Operation(summary = "Sửa quà tặng", description = "Đổi tên, ảnh, mô tả, cân nặng.")
    @PutMapping("/{productId}")
    public ApiResponse<GiftResponse> updateGift(@PathVariable Long productId,
                                                @Valid @RequestBody GiftUpsertRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật quà tặng", adminGiftService.update(productId, request));
    }

    @Operation(summary = "Bật / tắt quà tặng",
            description = "Tắt: 409 khi quà đang là quà của voucher đang bật / sắp diễn ra, hoặc đang giữ cho đơn chờ xác nhận.")
    @PutMapping("/{productId}/status")
    public ApiResponse<GiftResponse> updateGiftStatus(@PathVariable Long productId,
                                                      @Valid @RequestBody GiftStatusRequest request) {
        GiftResponse gift = adminGiftService.setStatus(productId, request.getIsActive());
        return new ApiResponse<>(true, request.getIsActive() ? "Đã bật quà tặng" : "Đã tắt quà tặng", gift);
    }
}
