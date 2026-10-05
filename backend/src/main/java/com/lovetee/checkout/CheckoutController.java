package com.lovetee.checkout;

import com.lovetee.checkout.dto.*;
import com.lovetee.checkout.service.CheckoutService;
import com.lovetee.checkout.service.InvoiceService;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CheckoutController {

    private final CheckoutService checkoutService;
    private final InvoiceService invoiceService;
    private final SecurityUtils securityUtils;

    @PostMapping("/checkout/preview")
    public ApiResponse<CheckoutPreviewResponse> preview(
            HttpServletRequest request,
            @RequestBody(required = false) CheckoutPreviewRequest body) {
        Long customerId = securityUtils.getCurrentCustomerId(request);
        CheckoutPreviewResponse response = checkoutService.previewCheckout(customerId, body);
        return ApiResponse.success(response);
    }

    @PostMapping("/invoices")
    public ApiResponse<CreateInvoiceResponse> createInvoice(
            HttpServletRequest request,
            @RequestBody(required = false) CreateInvoiceRequest body) {
        Long customerId = securityUtils.getCurrentCustomerId(request);
        CreateInvoiceResponse response = invoiceService.createInvoice(customerId, body);
        return ApiResponse.success(response);
    }

    @GetMapping("/me/invoices")
    public ApiResponse<List<InvoiceDetailResponse>> getMyInvoices(HttpServletRequest request) {
        Long customerId = securityUtils.getCurrentCustomerId(request);
        List<InvoiceDetailResponse> responses = invoiceService.getMyInvoices(customerId);
        return ApiResponse.success(responses);
    }

    @GetMapping("/me/invoices/{invoiceId}")
    public ApiResponse<InvoiceDetailResponse> getMyInvoice(
            HttpServletRequest request,
            @PathVariable Long invoiceId) {
        Long customerId = securityUtils.getCurrentCustomerId(request);
        InvoiceDetailResponse response = invoiceService.getMyInvoice(customerId, invoiceId);
        return ApiResponse.success(response);
    }

    @PutMapping("/me/invoices/{invoiceId}/cancel")
    public ApiResponse<InvoiceDetailResponse> cancelMyInvoice(
            HttpServletRequest request,
            @PathVariable Long invoiceId,
            @RequestBody(required = false) CancelInvoiceRequest body) {
        Long customerId = securityUtils.getCurrentCustomerId(request);
        InvoiceDetailResponse response = invoiceService.cancelMyInvoice(customerId, invoiceId, body);
        return ApiResponse.success(response);
    }
}
