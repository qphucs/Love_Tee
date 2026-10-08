package com.lovetee.checkout;

import com.lovetee.checkout.dto.*;
import com.lovetee.checkout.service.CheckoutService;
import com.lovetee.checkout.service.InvoiceService;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.voucher.dto.response.AvailableVoucherResponse;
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
    public ApiResponse<CheckoutPreviewResponse> preview(@RequestBody(required = false) CheckoutPreviewRequest body) {
        CheckoutPreviewResponse response = checkoutService.previewCheckout(securityUtils.getCurrentCustomerId(), body);
        return ApiResponse.success(response);
    }

    /** Voucher picker of the cart checkout: discount for this cart or the reason a voucher cannot be used. */
    @GetMapping("/checkout/vouchers")
    public ApiResponse<List<AvailableVoucherResponse>> getCheckoutVouchers() {
        return ApiResponse.success(checkoutService.voucherOptions(securityUtils.getCurrentCustomerId()));
    }

    @PostMapping("/invoices")
    public ApiResponse<CreateInvoiceResponse> createInvoice(@RequestBody(required = false) CreateInvoiceRequest body) {
        CreateInvoiceResponse response = invoiceService.createInvoice(securityUtils.getCurrentCustomerId(), body);
        return ApiResponse.success(response);
    }

    @GetMapping("/me/invoices")
    public ApiResponse<List<InvoiceDetailResponse>> getMyInvoices() {
        List<InvoiceDetailResponse> responses = invoiceService.getMyInvoices(securityUtils.getCurrentCustomerId());
        return ApiResponse.success(responses);
    }

    @GetMapping("/me/invoices/{invoiceId}")
    public ApiResponse<InvoiceDetailResponse> getMyInvoice(@PathVariable Long invoiceId) {
        InvoiceDetailResponse response = invoiceService.getMyInvoice(securityUtils.getCurrentCustomerId(), invoiceId);
        return ApiResponse.success(response);
    }

    @PutMapping("/me/invoices/{invoiceId}/cancel")
    public ApiResponse<InvoiceDetailResponse> cancelMyInvoice(
            @PathVariable Long invoiceId,
            @RequestBody(required = false) CancelInvoiceRequest body) {
        InvoiceDetailResponse response =
                invoiceService.cancelMyInvoice(securityUtils.getCurrentCustomerId(), securityUtils.getCurrentAccountId(),
                        invoiceId, body);
        return ApiResponse.success(response);
    }
}
