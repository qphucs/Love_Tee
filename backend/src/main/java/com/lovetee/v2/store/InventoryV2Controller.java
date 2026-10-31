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
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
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
 * API v2, stock of the shop (one stock): "Xuất nhập tồn". Staff: receipts and stocktakes; admin: issues and disposals
 * too. Stock only changes through documents, sales, cancellations and discontinuing; every change is a line of the
 * stock history; the report adds it up per SKU for a period.
 */
@Tag(name = ApiDocGroups.STOCK, description = ApiDocGroups.STOCK_DESC)
@RestController
@RequestMapping(ApiVersion.V2 + "/staff/inventory")
@RequiredArgsConstructor
public class InventoryV2Controller {

    private static final List<String> MOVEMENT_TYPES = List.of("import", "export", "adjust", "adjust_down", "dispose",
            "discontinue", "pos_sale", "online_sale", "cancel_restore");
    private static final List<String> DOCUMENT_TYPES = List.of("import", "export", "adjust", "dispose", "out");

    private final StockQueryService stockQueryService;
    private final StockDocumentService documentService;
    private final SecurityUtils securityUtils;

    /** A page of the "Xuất nhập tồn" report with the totals of the whole filtered report. */
    public record ReportPage(List<ReportRow> items, int page, int size, long totalItems, int totalPages,
                             LocalDate fromDate, LocalDate toDate, ReportTotals totals) {
    }

    /** A page of stock rows and the counts of the whole catalogue (filter chips). */
    public record StockPage(List<StockRow> items, int page, int size, long totalItems, int totalPages,
                            StockCounts counts) {
    }

    /** filter: all | low (1-5 left) | out (0); keyword: product name / code, SKU, barcode; sort: code | sku | name | stock. */
    @Operation(summary = "Số tồn",
            description = "Trang v2 kèm counts; mỗi dòng có stock, reserved (giữ cho đơn online chờ xác nhận), available = stock − reserved. filter: all | low | out; sort: code | sku | name | stock. v1: GET /staff/inventory ({ page, counts })")
    @GetMapping
    public StockPage stock(@RequestParam(required = false) String keyword,
                           @RequestParam(required = false) String filter,
                           @RequestParam(required = false) Integer categoryId,
                           @RequestParam(required = false) String sort,
                           @RequestParam(defaultValue = "0") int page,
                           @RequestParam(defaultValue = "10") int size) {
        V2Paging paging = V2Paging.of(page, size);
        String chosen = V2Params.oneOf("filter", filter, List.of("all", "low", "out"));
        StockList list = stockQueryService.list(securityUtils.getCurrentUser(), keyword,
                "all".equals(chosen) ? null : chosen, categoryId, V2Params.sort(sort, List.of("code", "sku", "name", "stock")),
                paging.page(), paging.size());
        PageResponse<StockRow> rows = list.page();
        return new StockPage(rows.getItems(), rows.getPage(), rows.getSize(), rows.getTotalItems(), rows.getTotalPages(),
                list.counts());
    }

    /** One SKU (stock 0 when it was never stocked). */
    @Operation(summary = "Tồn của một SKU",
            description = "v1: GET /staff/inventory/sku/{id}")
    @GetMapping("/{variantId}")
    public StockRow sku(@PathVariable Integer variantId) {
        return stockQueryService.row(securityUtils.getCurrentUser(), variantId);
    }

    /**
     * Stock history, newest first. type: import | export | adjust | adjust_down (stocktakes that lowered the stock) |
     * dispose | discontinue | pos_sale | online_sale | cancel_restore; actorId: the person; keyword: SKU, product code,
     * document or invoice code.
     */
    @Operation(summary = "Lịch sử xuất nhập",
            description = "type có adjust_down (\"Điều chỉnh giảm\"), actorId; giá trị lạ → 400. v1: GET /staff/inventory/movements")
    @GetMapping("/movements")
    public V2Page<MovementRow> movements(@RequestParam(required = false) Integer variantId,
                                         @RequestParam(required = false) Long productId,
                                         @RequestParam(required = false) String keyword,
                                         @RequestParam(required = false) String type,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
                                         @RequestParam(required = false) Integer actorId,
                                         @RequestParam(defaultValue = "0") int page,
                                         @RequestParam(defaultValue = "10") int size) {
        V2Paging paging = V2Paging.of(page, size);
        return V2Page.of(stockQueryService.movements(securityUtils.getCurrentUser(), variantId, productId, keyword,
                V2Params.oneOf("type", type, MOVEMENT_TYPES), fromDate, toDate, actorId, paging.page(), paging.size()));
    }

    /** People who changed stock (filter "Người thực hiện" of the history). */
    @Operation(summary = "Người đã thay đổi số tồn",
            description = "Mảng. v1: GET /staff/inventory/actors")
    @GetMapping("/actors")
    public List<Actor> actors() {
        return stockQueryService.actors(securityUtils.getCurrentUser());
    }

<<<<<<< HEAD
    /** Stock documents, newest first. type: import | adjust | dispose; keyword: document code, supplier, note. */
    @Operation(summary = "Danh sách phiếu xuất nhập",
            description = "type: import | adjust | dispose. v1: GET /staff/inventory/documents")
=======
    /** Stock documents, newest first. type: import | export | adjust | dispose | out; keyword: document code, supplier, note. */
    @Operation(summary = "Danh sách phiếu kho",
            description = "type: import | export | adjust | dispose, hoặc out (mọi phiếu xuất: xuất kho + xuất huỷ). v1: GET /staff/inventory/documents")
>>>>>>> origin/feature/cart-checkout-invoice
    @GetMapping("/documents")
    public V2Page<DocumentSummary> documents(@RequestParam(required = false) String type,
                                             @RequestParam(required = false) String keyword,
                                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
                                             @RequestParam(required = false) Integer actorId,
                                             @RequestParam(defaultValue = "0") int page,
                                             @RequestParam(defaultValue = "10") int size) {
        V2Paging paging = V2Paging.of(page, size);
        return V2Page.of(documentService.list(securityUtils.getCurrentUser(), V2Params.oneOf("type", type, DOCUMENT_TYPES),
                keyword, fromDate, toDate, actorId, paging.page(), paging.size()));
    }

    /** The document and its lines (stock before, change, stock after). */
    @Operation(summary = "Chi tiết phiếu xuất nhập",
            description = "v1: GET /staff/inventory/documents/{id}")
    @GetMapping("/documents/{documentId}")
    public DocumentDetail document(@PathVariable Integer documentId) {
        return documentService.get(securityUtils.getCurrentUser(), documentId);
    }

    /**
     * Receipt (import: quantity &gt; 0, supplier), issue (export, admin only: not above the stock, reason), stocktake
     * (adjust: counted quantity, reason; only lines that differ are written) or disposal (dispose, admin only: not above the
     * stock, reason). One transaction: a wrong line writes nothing. 201 with the document (code PN / PX / PK / PH + 6 digits).
     */
<<<<<<< HEAD
    @Operation(summary = "Lập phiếu xuất nhập nhiều dòng",
            description = "201 + Location; xuất huỷ chỉ admin. v1: POST /staff/inventory/documents",
=======
    @Operation(summary = "Lập phiếu kho nhiều dòng",
            description = "201 + Location; xuất kho và xuất huỷ chỉ admin. v1: POST /staff/inventory/documents",
>>>>>>> origin/feature/cart-checkout-invoice
            responses = {@ApiResponse(responseCode = "201", description = "Đã tạo (header Location trỏ tới tài nguyên mới)")})
    @PostMapping("/documents")
    public ResponseEntity<DocumentDetail> createDocument(@Valid @RequestBody DocumentRequest request) {
        DocumentDetail created = documentService.create(securityUtils.getCurrentUser(), request);
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/staff/inventory/documents/" + created.document().documentId()))
                .body(created);
    }

    /**
     * "Xuất nhập tồn" of a period (default: from the first day of this month until today): opening stock, received,
     * returned, sold, other out, stocktake adjustment and closing stock of every SKU that matters in the period.
     */
    @Operation(summary = "Báo cáo xuất nhập tồn",
            description = "Trang v2 kèm totals của cả báo cáo. Mỗi SKU: tồn đầu kỳ, nhập kho, hoàn kho (huỷ đơn), xuất bán, xuất khác (xuất kho, xuất huỷ, ngừng kinh doanh), kiểm kê (+/-), tồn cuối kỳ. includeEmpty: cả SKU không phát sinh. v1: GET /staff/inventory/report")
    @GetMapping("/report")
    public ReportPage report(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
                             @RequestParam(required = false) String keyword,
                             @RequestParam(required = false) Integer categoryId,
                             @RequestParam(defaultValue = "false") boolean includeEmpty,
                             @RequestParam(defaultValue = "0") int page,
                             @RequestParam(defaultValue = "10") int size) {
        V2Paging paging = V2Paging.of(page, size);
        StockReport report = stockQueryService.report(securityUtils.getCurrentUser(), fromDate, toDate, keyword,
                categoryId, includeEmpty, paging.page(), paging.size());
        PageResponse<ReportRow> rows = report.page();
        return new ReportPage(rows.getItems(), rows.getPage(), rows.getSize(), rows.getTotalItems(), rows.getTotalPages(),
                report.fromDate(), report.toDate(), report.totals());
    }

    /** The report as a CSV file for Excel (same filters). */
    @Operation(summary = "Tải báo cáo xuất nhập tồn (CSV)",
            description = "File .csv UTF-8, ngăn cách dấu chấm phẩy, mở được bằng Excel. Tối đa 5.000 SKU mỗi lần. v1: GET /staff/inventory/report/export")
    @GetMapping("/report/export")
    public ResponseEntity<byte[]> exportReport(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(defaultValue = "false") boolean includeEmpty) {
        ReportFile file = stockQueryService.reportFile(securityUtils.getCurrentUser(), fromDate, toDate, keyword,
                categoryId, includeEmpty);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + file.fileName() + "\"")
                .contentType(new MediaType("text", "csv", java.nio.charset.StandardCharsets.UTF_8))
                .body(file.content());
    }
}
