package com.lovetee.checkout;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.checkout.dto.AdminInvoiceSearchCriteria;
import com.lovetee.checkout.dto.AdminInvoiceSummaryResponse;
import com.lovetee.checkout.dto.InvoiceStatusUpdateRequest;
import com.lovetee.checkout.service.ShopInvoiceService;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * Invoices of the shop (API contract 14.1 - 14.3). /admin/invoices: admin, every invoice, refunds.
 * /staff/invoices: store staff (and admin) — online orders and the POS invoices of the own store, no refund.
 * Who may call which path is set in SecurityConfig; the data scope is applied by {@link ShopInvoiceService}.
 */
@Tag(name = ApiDocGroups.INVOICE, description = ApiDocGroups.INVOICE_DESC)
@RestController
@RequestMapping({"/api/v1/admin/invoices", "/api/v1/staff/invoices"})
@RequiredArgsConstructor
public class AdminInvoiceController {

    private final ShopInvoiceService shopInvoiceService;
    private final SecurityUtils securityUtils;

    /** Filters: keyword, customerPhone, invoiceStatus, paymentStatus, invoiceChannel, storeId (admin), fromDate, toDate (yyyy-MM-dd). */
    @Operation(summary = "Danh sách hoá đơn",
            description = "Lọc: keyword (mã đơn, tên hoặc SĐT người mua/nhận, mã khách; không dấu), customerPhone, invoiceStatus, paymentStatus, invoiceChannel, storeId (admin), fromDate, toDate (yyyy-MM-dd). Phân trang page + size (mặc định 20).")
    @GetMapping
    public ApiResponse<PageResponse<AdminInvoiceSummaryResponse>> getInvoices(
            @ModelAttribute AdminInvoiceSearchCriteria criteria,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.success(shopInvoiceService.search(securityUtils.getCurrentUser(), criteria, page, size));
    }

    @Operation(summary = "Chi tiết hoá đơn",
            description = "Dòng hàng, voucher, thanh toán, lịch sử trạng thái và các trạng thái được chuyển tiếp.")
    @GetMapping("/{invoiceId}")
    public ApiResponse<AdminInvoiceDetailResponse> getInvoice(@PathVariable Long invoiceId) {
        return ApiResponse.success(shopInvoiceService.getInvoice(securityUtils.getCurrentUser(), invoiceId));
    }

    @Operation(summary = "Đổi trạng thái hoá đơn",
            description = "Đơn online: pending → confirmed → processing → shipping → completed; huỷ khi pending / confirmed. Admin hoàn tiền (refunded) đơn đã hoàn tất. Xác nhận thì trừ kho tổng, huỷ thì cộng lại kho.")
    @PutMapping("/{invoiceId}/status")
    public ApiResponse<AdminInvoiceDetailResponse> updateStatus(
            @PathVariable Long invoiceId,
            @Valid @RequestBody InvoiceStatusUpdateRequest request) {
        AdminInvoiceDetailResponse invoice = shopInvoiceService.changeStatus(securityUtils.getCurrentUser(), invoiceId, request);
        return new ApiResponse<>(true, "Đã cập nhật trạng thái hóa đơn", invoice);
    }
}
