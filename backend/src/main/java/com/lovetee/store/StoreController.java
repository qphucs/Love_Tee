package com.lovetee.store;

import com.lovetee.common.dto.StatusUpdateRequest;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.store.dto.StoreDtos.StoreRequest;
import com.lovetee.store.dto.StoreDtos.StoreResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** Stores and warehouses (admin only). No DELETE: a store is turned off with PUT /{id}/status. */
@Tag(name = ApiDocGroups.ADMIN_STORE, description = ApiDocGroups.ADMIN_STORE_DESC)
@RestController
@RequestMapping("/api/v1/admin/stores")
@RequiredArgsConstructor
public class StoreController {

    private final StoreService storeService;

    /** Drop-down lists: active stores, or every store with includeInactive=true. */
    @Operation(summary = "Cửa hàng cho danh sách chọn",
            description = "Mặc định chỉ cửa hàng đang hoạt động; includeInactive=true để lấy tất cả.")
    @GetMapping
    public ApiResponse<List<StoreResponse>> getStores(@RequestParam(defaultValue = "false") boolean includeInactive) {
        return ApiResponse.success(storeService.list(includeInactive));
    }

    /** The "Cửa hàng & kho" table. status: active | inactive; type: warehouse | store; sort: code|name|createdAt,asc|desc. */
    @Operation(summary = "Bảng cửa hàng & kho",
            description = "status: active | inactive; type: warehouse | store; sort: code | name | createdAt.")
    @GetMapping("/search")
    public ApiResponse<PageResponse<StoreResponse>> search(@RequestParam(required = false) String keyword,
                                                          @RequestParam(required = false) String status,
                                                          @RequestParam(required = false) String type,
                                                          @RequestParam(required = false) String sort,
                                                          @RequestParam(defaultValue = "0") int page,
                                                          @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(storeService.search(keyword, status, type, sort, page, size));
    }

    @Operation(summary = "Chi tiết cửa hàng")
    @GetMapping("/{storeId}")
    public ApiResponse<StoreResponse> getStore(@PathVariable Integer storeId) {
        return ApiResponse.success(storeService.get(storeId));
    }

    @Operation(summary = "Thêm cửa hàng / kho",
            description = "Mã CH + số tự sinh. Không tạo kho tổng thứ hai đang hoạt động.")
    @PostMapping
    public ApiResponse<StoreResponse> createStore(@Valid @RequestBody StoreRequest request) {
        StoreResponse store = storeService.create(request);
        return new ApiResponse<>(true, "Đã thêm " + store.storeName() + " (" + store.storeCode() + ")", store);
    }

    @Operation(summary = "Sửa cửa hàng / kho",
            description = "Không đổi kho tổng duy nhất thành cửa hàng.")
    @PutMapping("/{storeId}")
    public ApiResponse<StoreResponse> updateStore(@PathVariable Integer storeId, @Valid @RequestBody StoreRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật cửa hàng/kho", storeService.update(storeId, request));
    }

    @Operation(summary = "Bật / tắt cửa hàng",
            description = "409 khi còn nhân viên hoặc ca đang mở, hoặc khi tắt kho tổng duy nhất.")
    @PutMapping("/{storeId}/status")
    public ApiResponse<StoreResponse> updateStatus(@PathVariable Integer storeId,
                                                   @Valid @RequestBody StatusUpdateRequest request) {
        StoreResponse store = storeService.setStatus(storeId, request.getIsActive());
        return new ApiResponse<>(true, (request.getIsActive() ? "Đã bật " : "Đã tắt ") + store.storeName(), store);
    }
}
