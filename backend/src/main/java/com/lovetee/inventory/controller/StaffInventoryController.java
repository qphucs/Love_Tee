package com.lovetee.inventory.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.inventory.dto.StockDtos.*;
import com.lovetee.inventory.service.StockDocumentService;
import com.lovetee.inventory.service.StockQueryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

/**
 * Stock of the stores (staff and admin). Staff always work on their own store (another storeId answers 403) and
 * write receipts and stocktakes; disposals are admin only. The admin chooses the store with storeId (lists without
 * storeId cover every store). Prices and products are not editable here. Paging: page (zero-based), size.
 */
@RestController
@RequestMapping("/api/v1/staff/inventory")
@RequiredArgsConstructor
public class StaffInventoryController {

    private final StockQueryService stockQueryService;
    private final StockDocumentService documentService;
    private final SecurityUtils securityUtils;

    /** filter: all | low (1-5 left) | out (0). keyword: product name / code, SKU, barcode. sort: code|sku|name|stock,asc|desc. */
    @GetMapping
    public ApiResponse<StockList> getStock(@RequestParam(required = false) Integer storeId,
                                           @RequestParam(required = false) String keyword,
                                           @RequestParam(required = false) String filter,
                                           @RequestParam(required = false) Integer categoryId,
                                           @RequestParam(required = false) String sort,
                                           @RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(stockQueryService.list(securityUtils.getCurrentUser(), storeId, keyword, filter,
                categoryId, sort, page, size));
    }

    /** One SKU of the store (stock 0 when the store never had it). */
    @GetMapping("/sku/{variantId}")
    public ApiResponse<StockRow> getSku(@PathVariable Integer variantId, @RequestParam(required = false) Integer storeId) {
        return ApiResponse.success(stockQueryService.row(securityUtils.getCurrentUser(), storeId, variantId));
    }

    /** One-line receipt from the stock list. */
    @PostMapping("/import")
    public ApiResponse<StockRow> importStock(@Valid @RequestBody ImportRequest request) {
        return new ApiResponse<>(true, "Đã nhập hàng", documentService.importOne(securityUtils.getCurrentUser(), request));
    }

    /** One-line stocktake from the stock list. */
    @PostMapping("/adjust")
    public ApiResponse<StockRow> adjust(@Valid @RequestBody AdjustRequest request) {
        return new ApiResponse<>(true, "Đã điều chỉnh tồn kho", documentService.adjustOne(securityUtils.getCurrentUser(), request));
    }

    /** History of one SKU (storeId: staff = own store; admin = the store, or every store when empty). */
    @GetMapping("/{variantId}/movements")
    public ApiResponse<PageResponse<MovementRow>> getMovements(@PathVariable Integer variantId,
                                                               @RequestParam(required = false) Integer storeId,
                                                               @RequestParam(defaultValue = "0") int page,
                                                               @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(stockQueryService.movements(securityUtils.getCurrentUser(), storeId, variantId, null,
                null, null, null, null, null, page, size));
    }

    /**
     * Stock history. type: import | adjust | dispose | discontinue | pos_sale | online_sale | cancel_restore, or
     * adjust_down (stocktakes that lowered the stock); actorId: the person.
     */
    @GetMapping("/movements")
    public ApiResponse<PageResponse<MovementRow>> searchMovements(
            @RequestParam(required = false) Integer storeId,
            @RequestParam(required = false) Integer variantId,
            @RequestParam(required = false) Long productId,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) Integer actorId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(stockQueryService.movements(securityUtils.getCurrentUser(), storeId, variantId, productId,
                keyword, type, fromDate, toDate, actorId, page, size));
    }

    /** People who changed stock (filter of the history). */
    @GetMapping("/actors")
    public ApiResponse<List<Actor>> getActors(@RequestParam(required = false) Integer storeId) {
        return ApiResponse.success(stockQueryService.actors(securityUtils.getCurrentUser(), storeId));
    }

    /** Stock documents. type: import | adjust | dispose; keyword: document code, supplier, note. */
    @GetMapping("/documents")
    public ApiResponse<PageResponse<DocumentSummary>> getDocuments(
            @RequestParam(required = false) Integer storeId,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) Integer actorId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(documentService.list(securityUtils.getCurrentUser(), storeId, type, keyword, fromDate,
                toDate, actorId, page, size));
    }

    @GetMapping("/documents/{documentId}")
    public ApiResponse<DocumentDetail> getDocument(@PathVariable Integer documentId) {
        return ApiResponse.success(documentService.get(securityUtils.getCurrentUser(), documentId));
    }

    @PostMapping("/documents")
    public ApiResponse<DocumentDetail> createDocument(@Valid @RequestBody DocumentRequest request) {
        DocumentDetail created = documentService.create(securityUtils.getCurrentUser(), request);
        return new ApiResponse<>(true, "Đã lập " + created.document().typeLabel().toLowerCase() + " "
                + created.document().documentCode(), created);
    }
}
