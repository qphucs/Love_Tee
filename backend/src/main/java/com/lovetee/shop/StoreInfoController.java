package com.lovetee.shop;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

/** Information of the one shop: public read (site footer, receipts, POS app) and admin edit. */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class StoreInfoController {

    private final StoreSettingsService storeSettingsService;
    private final SecurityUtils securityUtils;

    @Tag(name = ApiDocGroups.CATALOG)
    @Operation(summary = "Thông tin cửa hàng",
            description = "Tên, SĐT, email, địa chỉ và lời cảm ơn in trên hoá đơn. Không cần đăng nhập. v2: GET /api/v2/store-info")
    @GetMapping("/store-info")
    public ApiResponse<StoreInfo> storeInfo() {
        return ApiResponse.success(storeSettingsService.info());
    }

    @Tag(name = ApiDocGroups.ADMIN_STORE, description = ApiDocGroups.ADMIN_STORE_DESC)
    @Operation(summary = "Xem thông tin cửa hàng (để sửa)")
    @GetMapping("/admin/store-settings")
    public ApiResponse<StoreInfo> settings() {
        return ApiResponse.success(storeSettingsService.info());
    }

    @Tag(name = ApiDocGroups.ADMIN_STORE)
    @Operation(summary = "Cập nhật thông tin cửa hàng",
            description = "storeName bắt buộc (tối đa 100 ký tự); phone 10–11 số bắt đầu bằng 0; email đúng định dạng; để trống = không hiển thị.")
    @PutMapping("/admin/store-settings")
    public ApiResponse<StoreInfo> update(@Valid @RequestBody StoreSettingsRequest request) {
        return ApiResponse.success(storeSettingsService.update(request, securityUtils.getCurrentAccountId()));
    }
}
