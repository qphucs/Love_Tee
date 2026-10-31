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
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * Stock of the shop (one stock, staff and admin): "Xuất nhập tồn". Staff write receipts and stocktakes; issues and
 * disposals are admin only; everybody reads the stock, the history and the report.
 * reserved = quantity held by online orders waiting for confirmation, available = stock - reserved.
 * Prices and products are not editable here. Paging: page (zero-based), size.
 */
@Tag(name = ApiDocGroups.STOCK, description = ApiDocGroups.STOCK_DESC)
@RestController
@RequestMapping("/api/v1/staff/inventory")
@RequiredArgsConstructor
public class StaffInventoryController {

    private final StockQueryService stockQueryService;
    private final StockDocumentService documentService;
    private final SecurityUtils securityUtils;

    /** filter: all | low (1-5 left) | out (0). keyword: product name / code, SKU, barcode. sort: code|sku|name|stock,asc|desc. */
    @Operation(summary = "Số tồn",
            description = "Mỗi SKU: tồn (stock), đang giữ cho đơn online chờ xác nhận (reserved) và có thể bán (available = stock − reserved). filter: all | low (còn 1–5) | out (hết hàng); keyword: tên / mã SP, SKU, mã vạch; sort: code | sku | name | stock.")
    @GetMapping
    public ApiResponse<StockList> getStock(@RequestParam(required = false) String keyword,
                                           @RequestParam(required = false) String filter,
                                           @RequestParam(required = false) Integer categoryId,
                                           @RequestParam(required = false) String sort,
                                           @RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(stockQueryService.list(securityUtils.getCurrentUser(), keyword, filter,
                categoryId, sort, page, size));
    }

    /** One SKU (stock 0 when it was never stocked). */
    @Operation(summary = "Tồn của một SKU",
            description = "Tồn = 0 khi SKU chưa từng nhập hàng; kèm reserved và available.")
    @GetMapping("/sku/{variantId}")
    public ApiResponse<StockRow> getSku(@PathVariable Integer variantId) {
        return ApiResponse.success(stockQueryService.row(securityUtils.getCurrentUser(), variantId));
    }

    /** One-line receipt from the stock list. */
    @Operation(summary = "Nhập hàng nhanh một SKU",
            description = "Tạo phiếu nhập một dòng (PN...). Không nhập được SKU đã ngừng kinh doanh.")
    @PostMapping("/import")
    public ApiResponse<StockRow> importStock(@Valid @RequestBody ImportRequest request) {
        return new ApiResponse<>(true, "Đã nhập hàng", documentService.importOne(securityUtils.getCurrentUser(), request));
    }

    /** One-line stocktake from the stock list. */
    @Operation(summary = "Kiểm kê nhanh một SKU",
            description = "Tạo phiếu kiểm kê một dòng (PK...) với số thực tế và lý do bắt buộc.")
    @PostMapping("/adjust")
    public ApiResponse<StockRow> adjust(@Valid @RequestBody AdjustRequest request) {
        return new ApiResponse<>(true, "Đã điều chỉnh số tồn", documentService.adjustOne(securityUtils.getCurrentUser(), request));
    }

    /** History of one SKU. */
    @Operation(summary = "Lịch sử xuất nhập của một SKU",
            description = "Mới nhất trước; phân trang page + size.")
    @GetMapping("/{variantId}/movements")
    public ApiResponse<PageResponse<MovementRow>> getMovements(@PathVariable Integer variantId,
                                                               @RequestParam(defaultValue = "0") int page,
                                                               @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(stockQueryService.movements(securityUtils.getCurrentUser(), variantId, null,
                null, null, null, null, null, page, size));
    }

    /**
     * Stock history. type: import | export | adjust | dispose | discontinue | pos_sale | online_sale | cancel_restore, or
     * adjust_down (stocktakes that lowered the stock); actorId: the person.
     */
<<<<<<< HEAD
    @Operation(summary = "Lịch sử xuất nhập",
            description = "type: import | adjust | dispose | discontinue | pos_sale | online_sale | cancel_restore, hoặc adjust_down (\"Điều chỉnh giảm\": kiểm kê làm giảm tồn); actorId: người thực hiện; keyword: SKU, mã SP, mã phiếu, mã hoá đơn.")
=======
    @Operation(summary = "Lịch sử kho",
            description = "type: import | export | adjust | dispose | discontinue | pos_sale | online_sale | cancel_restore, hoặc adjust_down (\"Điều chỉnh giảm\": kiểm kê làm giảm tồn); actorId: người thực hiện; keyword: SKU, mã SP, mã phiếu, mã hoá đơn.")
>>>>>>> origin/feature/cart-checkout-invoice
    @GetMapping("/movements")
    public ApiResponse<PageResponse<MovementRow>> searchMovements(
            @RequestParam(required = false) Integer variantId,
            @RequestParam(required = false) Long productId,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) Integer actorId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(stockQueryService.movements(securityUtils.getCurrentUser(), variantId, productId,
                keyword, type, fromDate, toDate, actorId, page, size));
    }

    /** People who changed stock (filter of the history). */
    @Operation(summary = "Người đã thay đổi số tồn",
            description = "Dùng cho bộ lọc \"Người thực hiện\".")
    @GetMapping("/actors")
    public ApiResponse<List<Actor>> getActors() {
        return ApiResponse.success(stockQueryService.actors(securityUtils.getCurrentUser()));
    }

<<<<<<< HEAD
    /** Stock documents. type: import | adjust | dispose; keyword: document code, supplier, note. */
    @Operation(summary = "Danh sách phiếu xuất nhập",
            description = "type: import | adjust | dispose; keyword: mã phiếu, nhà cung cấp, ghi chú; lọc ngày, người lập.")
=======
    /** Stock documents. type: import | export | adjust | dispose | out; keyword: document code, supplier, note. */
    @Operation(summary = "Danh sách phiếu kho",
            description = "type: import | export | adjust | dispose, hoặc out (mọi phiếu xuất: xuất kho + xuất huỷ); keyword: mã phiếu, nhà cung cấp, ghi chú; lọc ngày, người lập.")
>>>>>>> origin/feature/cart-checkout-invoice
    @GetMapping("/documents")
    public ApiResponse<PageResponse<DocumentSummary>> getDocuments(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) Integer actorId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(documentService.list(securityUtils.getCurrentUser(), type, keyword, fromDate,
                toDate, actorId, page, size));
    }

    @Operation(summary = "Chi tiết phiếu xuất nhập",
            description = "Từng dòng: tồn trước, thay đổi, tồn sau.")
    @GetMapping("/documents/{documentId}")
    public ApiResponse<DocumentDetail> getDocument(@PathVariable Integer documentId) {
        return ApiResponse.success(documentService.get(securityUtils.getCurrentUser(), documentId));
    }

<<<<<<< HEAD
    @Operation(summary = "Lập phiếu xuất nhập nhiều dòng",
            description = "Phiếu nhập (> 0, nhà cung cấp), kiểm kê (số thực tế, lý do), xuất huỷ (chỉ admin, không vượt tồn, lý do). Một dòng lỗi thì cả phiếu không ghi gì.")
=======
    @Operation(summary = "Lập phiếu kho nhiều dòng",
            description = "Phiếu nhập (> 0, nhà cung cấp), xuất kho (chỉ admin, không vượt tồn, lý do), kiểm kê (số thực tế, lý do), xuất huỷ (chỉ admin, không vượt tồn, lý do). Một dòng lỗi thì cả phiếu không ghi gì.")
>>>>>>> origin/feature/cart-checkout-invoice
    @PostMapping("/documents")
    public ApiResponse<DocumentDetail> createDocument(@Valid @RequestBody DocumentRequest request) {
        DocumentDetail created = documentService.create(securityUtils.getCurrentUser(), request);
        return new ApiResponse<>(true, "Đã lập " + created.document().typeLabel().toLowerCase() + " "
                + created.document().documentCode(), created);
    }

    /**
     * "Xuất nhập tồn" of a period: opening stock, received, returned, sold, other out, stocktake adjustment and closing stock
     * of every SKU that matters in the period, with the totals of the whole filtered report.
     */
    @Operation(summary = "Báo cáo xuất nhập tồn",
            description = "Từng SKU trong khoảng ngày (mặc định từ đầu tháng đến hôm nay): tồn đầu kỳ, nhập kho, hoàn kho (huỷ đơn), xuất bán, xuất khác (xuất kho, xuất huỷ, ngừng kinh doanh), kiểm kê (+/-) và tồn cuối kỳ, kèm tổng của cả báo cáo. Tồn đầu + nhập + hoàn − bán − xuất khác + kiểm kê = tồn cuối. includeEmpty: cả SKU không phát sinh; keyword, categoryId để lọc.")
    @GetMapping("/report")
    public ApiResponse<StockReport> getReport(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(defaultValue = "false") boolean includeEmpty,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(stockQueryService.report(securityUtils.getCurrentUser(), fromDate, toDate, keyword,
                categoryId, includeEmpty, page, size));
    }

    /** The same report as a CSV file (Excel). */
    @Operation(summary = "Tải báo cáo xuất nhập tồn (CSV)",
            description = "Cùng bộ lọc với báo cáo, trả file .csv mở được bằng Excel (UTF-8, ngăn cách dấu chấm phẩy). Tối đa 5.000 SKU mỗi lần.")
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
