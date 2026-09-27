package com.lovetee.checkout;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;
@RestController @RequestMapping("/api/v1")
public class CheckoutController {
    @PostMapping("/checkout/preview") public ApiResponse<Object> preview() { return ApiResponse.success(null); }
    @PostMapping("/invoices") public ApiResponse<Object> createInvoice() { return ApiResponse.success(null); }
    @GetMapping("/me/invoices") public ApiResponse<Object> getMyInvoices() { return ApiResponse.success(null); }
    @GetMapping("/me/invoices/{invoiceId}") public ApiResponse<Object> getMyInvoice(@PathVariable String invoiceId) { return ApiResponse.success(null); }
    @PutMapping("/me/invoices/{invoiceId}/cancel") public ApiResponse<Object> cancelMyInvoice(@PathVariable String invoiceId) { return ApiResponse.success(null); }
}
