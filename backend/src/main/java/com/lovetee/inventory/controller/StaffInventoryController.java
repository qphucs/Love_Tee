package com.lovetee.inventory.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.inventory.dto.StockDtos.*;
import com.lovetee.inventory.service.InventoryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

/**
 * Stock of a store (staff and admin). Staff always work on their own store (another storeId answers 403);
 * the admin chooses the store with storeId. Prices and products are not editable here.
 */
@RestController
@RequestMapping("/api/v1/staff/inventory")
@RequiredArgsConstructor
public class StaffInventoryController {

    private final InventoryService inventoryService;
    private final SecurityUtils securityUtils;

    /** filter: all | low (1-5 left) | out (0). keyword: product name, SKU or barcode. */
    @GetMapping
    public ApiResponse<StockList> getStock(@RequestParam(required = false) Integer storeId,
                                           @RequestParam(required = false) String keyword,
                                           @RequestParam(required = false) String filter,
                                           @RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.success(inventoryService.list(securityUtils.getCurrentUser(), storeId, keyword, filter, page, size));
    }

    @PostMapping("/import")
    public ApiResponse<StockRow> importStock(@Valid @RequestBody ImportRequest request) {
        return new ApiResponse<>(true, "Đã nhập hàng", inventoryService.importStock(securityUtils.getCurrentUser(), request));
    }

    @PostMapping("/adjust")
    public ApiResponse<StockRow> adjust(@Valid @RequestBody AdjustRequest request) {
        return new ApiResponse<>(true, "Đã điều chỉnh tồn kho", inventoryService.adjust(securityUtils.getCurrentUser(), request));
    }

    @GetMapping("/{variantId}/movements")
    public ApiResponse<PageResponse<Movement>> getMovements(@PathVariable Integer variantId,
                                                            @RequestParam(required = false) Integer storeId,
                                                            @RequestParam(defaultValue = "0") int page,
                                                            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.success(inventoryService.movements(securityUtils.getCurrentUser(), storeId, variantId, page, size));
    }
}
