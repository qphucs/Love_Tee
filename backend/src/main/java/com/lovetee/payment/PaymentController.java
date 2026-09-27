package com.lovetee.payment;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;
@RestController @RequestMapping("/api/v1")
public class PaymentController {
    @PostMapping("/payment-transactions/cod") public ApiResponse<Object> cod() { return ApiResponse.success(null); }
    @PostMapping("/payment-transactions/bank-transfer") public ApiResponse<Object> bankTransfer() { return ApiResponse.success(null); }
    @PostMapping("/pos/invoices/{invoiceId}/payments") public ApiResponse<Object> posPayment(@PathVariable String invoiceId) { return ApiResponse.success(null); }
}
