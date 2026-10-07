package com.lovetee.checkout;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.checkout.dto.AdminInvoiceSearchCriteria;
import com.lovetee.checkout.dto.AdminInvoiceSummaryResponse;
import com.lovetee.checkout.dto.InvoiceStatusUpdateRequest;
import com.lovetee.checkout.service.AdminInvoiceService;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

/** Admin invoices (pos_staff, manager, admin — see SecurityConfig). API contract 14.1 - 14.3. */
@RestController
@RequestMapping("/api/v1/admin/invoices")
@RequiredArgsConstructor
public class AdminInvoiceController {

    private final AdminInvoiceService adminInvoiceService;
    private final SecurityUtils securityUtils;

    /** Filters: keyword, customerPhone, invoiceStatus, paymentStatus, invoiceChannel, fromDate, toDate (yyyy-MM-dd). */
    @GetMapping
    public ApiResponse<PageResponse<AdminInvoiceSummaryResponse>> getInvoices(
            @ModelAttribute AdminInvoiceSearchCriteria criteria,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.success(adminInvoiceService.searchInvoices(criteria, page, size));
    }

    @GetMapping("/{invoiceId}")
    public ApiResponse<AdminInvoiceDetailResponse> getInvoice(@PathVariable Long invoiceId) {
        return ApiResponse.success(adminInvoiceService.getInvoice(invoiceId));
    }

    @PutMapping("/{invoiceId}/status")
    public ApiResponse<AdminInvoiceDetailResponse> updateStatus(
            @PathVariable Long invoiceId,
            @Valid @RequestBody InvoiceStatusUpdateRequest request) {
        AdminInvoiceDetailResponse invoice = adminInvoiceService.changeStatus(
                invoiceId, request.getInvoiceStatus(), request.getNote(), securityUtils.getCurrentAccountId());
        return new ApiResponse<>(true, "Đã cập nhật trạng thái hóa đơn", invoice);
    }
}
