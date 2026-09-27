package com.lovetee.dashboard;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;
@RestController @RequestMapping("/api/v1/admin")
public class AdminController {
    @GetMapping("/dashboard/summary") public ApiResponse<Object> summary() { return ApiResponse.success(null); }
    @GetMapping("/products") public ApiResponse<Object> getProducts() { return ApiResponse.success(null); }
    @PostMapping("/products") public ApiResponse<Object> createProduct() { return ApiResponse.success(null); }
    @PutMapping("/products/{productId}") public ApiResponse<Object> updateProduct(@PathVariable String productId) { return ApiResponse.success(null); }
    @DeleteMapping("/products/{productId}") public ApiResponse<Object> deleteProduct(@PathVariable String productId) { return ApiResponse.success(null); }
    @GetMapping("/invoices") public ApiResponse<Object> getInvoices() { return ApiResponse.success(null); }
    @GetMapping("/invoices/{invoiceId}") public ApiResponse<Object> getInvoice(@PathVariable String invoiceId) { return ApiResponse.success(null); }
    @PutMapping("/invoices/{invoiceId}/status") public ApiResponse<Object> updateInvoiceStatus(@PathVariable String invoiceId) { return ApiResponse.success(null); }
    @GetMapping("/customers") public ApiResponse<Object> getCustomers() { return ApiResponse.success(null); }
    @GetMapping("/vouchers") public ApiResponse<Object> getVouchers() { return ApiResponse.success(null); }
    @GetMapping("/milestones") public ApiResponse<Object> getMilestones() { return ApiResponse.success(null); }
}
