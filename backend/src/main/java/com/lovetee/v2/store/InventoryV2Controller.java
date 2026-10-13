package com.lovetee.v2.store;

import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.inventory.dto.StockDtos.*;
import com.lovetee.inventory.service.StockDocumentService;
import com.lovetee.inventory.service.StockQueryService;
import com.lovetee.v2.common.V2Page;
import com.lovetee.v2.common.V2Paging;
import com.lovetee.v2.common.V2Params;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.time.LocalDate;
import java.util.List;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.annotations.responses.ApiResponse;

/**
 * API v2, stock of the stores. Staff: their own store (another storeId is 403), receipts and stocktakes; admin: storeId
 * chooses the store (history and documents without storeId cover every store), disposals too. Stock only changes
 * through documents, sales, cancellations and discontinuing; every change is a line of the stock history.
 */
@Tag(name = ApiDocGroups.STOCK, description = ApiDocGroups.STOCK_DESC)
@RestController
@RequestMapping(ApiVersion.V2 + "/staff/inventory")
@RequiredArgsConstructor
public class InventoryV2Controller {

    private static final List<String> MOVEMENT_TYPES = List.of("import", "adjust", "adjust_down", "dispose", "discontinue",
            "pos_sale", "online_sale", "cancel_restore");
    private static final List<String> DOCUMENT_TYPES = List.of("import", "adjust", "dispose");

    private final StockQueryService stockQueryService;
    private final StockDocumentService documentService;
    private final SecurityUtils securityUtils;

    /** A page of stock rows with the store shown and the counts of the whole store (filter chips). */
    public record StockPage(List<StockRow> items, int page, int size, long totalItems, int totalPages,
                            StoreRef store, StockCounts counts) {
    }

    public record StoreRef(Integer storeId, String storeCode, String storeName) {
    }

    /** filter: all | low (1-5 left) | out (0); keyword: product name / code, SKU, barcode; sort: code | sku | name | stock. */
    @Operation(summary = "Tồn kho theo cửa hàng",
            description = "Trang v2 kèm store và counts; filter: all | low | out; sort: code | sku | name | stock. v1: GET /staff/inventory ({ storeId, page, counts })")
    @GetMapping
    public StockPage stock(@RequestParam(required = false) Integer storeId,
                           @RequestParam(required = false) String keyword,
                           @RequestParam(required = false) String filter,
                           @RequestParam(required = false) Integer categoryId,
                           @RequestParam(required = false) String sort,
                           @RequestParam(defaultValue = "0") int page,
                           @RequestParam(defaultValue = "10") int size) {
        V2Paging paging = V2Paging.of(page, size);
        String chosen = V2Params.oneOf("filter", filter, List.of("all", "low", "out"));
        StockList list = stockQueryService.list(securityUtils.getCurrentUser(), storeId, keyword,
                "all".equals(chosen) ? null : chosen, categoryId, V2Params.sort(sort, List.of("code", "sku", "name", "stock")),
                paging.page(), paging.size());
        PageResponse<StockRow> rows = list.page();
        return new StockPage(rows.getItems(), rows.getPage(), rows.getSize(), rows.getTotalItems(), rows.getTotalPages(),
                new StoreRef(list.storeId(), list.storeCode(), list.storeName()), list.counts());
    }

    /** One SKU of the store (stock 0 when the store never had it). */
    @Operation(summary = "Tồn của một SKU tại cửa hàng",
            description = "v1: GET /staff/inventory/sku/{id}")
    @GetMapping("/{variantId}")
    public StockRow sku(@PathVariable Integer variantId, @RequestParam(required = false) Integer storeId) {
        return stockQueryService.row(securityUtils.getCurrentUser(), storeId, variantId);
    }

    /**
     * Stock history, newest first. type: import | adjust | adjust_down (stocktakes that lowered the stock) | dispose |
     * discontinue | pos_sale | online_sale | cancel_restore; actorId: the person; keyword: SKU, product code, document or
     * invoice code.
     */
    @Operation(summary = "Lịch sử kho",
            description = "type có adjust_down (\"Điều chỉnh giảm\"), actorId; giá trị lạ → 400. v1: GET /staff/inventory/movements")
    @GetMapping("/movements")
    public V2Page<MovementRow> movements(@RequestParam(required = false) Integer storeId,
                                         @RequestParam(required = false) Integer variantId,
                                         @RequestParam(required = false) Long productId,
                                         @RequestParam(required = false) String keyword,
                                         @RequestParam(required = false) String type,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
                                         @RequestParam(required = false) Integer actorId,
                                         @RequestParam(defaultValue = "0") int page,
                                         @RequestParam(defaultValue = "10") int size) {
        V2Paging paging = V2Paging.of(page, size);
        return V2Page.of(stockQueryService.movements(securityUtils.getCurrentUser(), storeId, variantId, productId, keyword,
                V2Params.oneOf("type", type, MOVEMENT_TYPES), fromDate, toDate, actorId, paging.page(), paging.size()));
    }

    /** People who changed stock (filter "Người thực hiện" of the history). */
    @Operation(summary = "Người đã thay đổi tồn kho",
            description = "Mảng. v1: GET /staff/inventory/actors")
    @GetMapping("/actors")
    public List<Actor> actors(@RequestParam(required = false) Integer storeId) {
        return stockQueryService.actors(securityUtils.getCurrentUser(), storeId);
    }

    /** Stock documents, newest first. type: import | adjust | dispose; keyword: document code, supplier, note. */
    @Operation(summary = "Danh sách phiếu kho",
            description = "type: import | adjust | dispose. v1: GET /staff/inventory/documents")
    @GetMapping("/documents")
    public V2Page<DocumentSummary> documents(@RequestParam(required = false) Integer storeId,
                                             @RequestParam(required = false) String type,
                                             @RequestParam(required = false) String keyword,
                                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
                                             @RequestParam(required = false) Integer actorId,
                                             @RequestParam(defaultValue = "0") int page,
                                             @RequestParam(defaultValue = "10") int size) {
        V2Paging paging = V2Paging.of(page, size);
        return V2Page.of(documentService.list(securityUtils.getCurrentUser(), storeId, V2Params.oneOf("type", type, DOCUMENT_TYPES),
                keyword, fromDate, toDate, actorId, paging.page(), paging.size()));
    }

    /** The document and its lines (stock before, change, stock after). */
    @Operation(summary = "Chi tiết phiếu kho",
            description = "v1: GET /staff/inventory/documents/{id}")
    @GetMapping("/documents/{documentId}")
    public DocumentDetail document(@PathVariable Integer documentId) {
        return documentService.get(securityUtils.getCurrentUser(), documentId);
    }

    /**
     * Receipt (import: quantity &gt; 0, supplier), stocktake (adjust: counted quantity, reason; only lines that differ are
     * written) or disposal (dispose, admin only: not above the stock, reason). One transaction: a wrong line writes
     * nothing. 201 with the document (code PN / PK / PH + 6 digits).
     */
    @Operation(summary = "Lập phiếu kho nhiều dòng",
            description = "201 + Location; xuất huỷ chỉ admin. v1: POST /staff/inventory/documents",
            responses = {@ApiResponse(responseCode = "201", description = "Đã tạo (header Location trỏ tới tài nguyên mới)")})
    @PostMapping("/documents")
    public ResponseEntity<DocumentDetail> createDocument(@Valid @RequestBody DocumentRequest request) {
        DocumentDetail created = documentService.create(securityUtils.getCurrentUser(), request);
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/staff/inventory/documents/" + created.document().documentId()))
                .body(created);
    }
}
