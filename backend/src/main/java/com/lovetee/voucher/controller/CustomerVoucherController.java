package com.lovetee.voucher.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.voucher.dto.VoucherDTO.*;
import com.lovetee.voucher.service.VoucherService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;

@RestController
@RequestMapping("/api/v1")
public class CustomerVoucherController {

    @Autowired
    private VoucherService voucherService;

    // Hardcoded customer ID for now since no real security is implemented in this snippet
    private Integer getCurrentCustomerId() {
        return 1; // Assuming customer 1 is logged in
    }

    @GetMapping("/me/vouchers")
    public ApiResponse<Object> getMyVouchers(@RequestParam(required = false) String status) {
        return ApiResponse.success(voucherService.getMyVouchers(getCurrentCustomerId(), status));
    }

    @GetMapping("/vouchers/available")
    public ApiResponse<Object> getAvailableVouchers(
            @RequestParam BigDecimal subtotalAmount,
            @RequestParam(required = false) Integer coupleId) {
        return ApiResponse.success(voucherService.getAvailableVouchers(getCurrentCustomerId(), subtotalAmount, coupleId));
    }

    @PostMapping("/vouchers/validate")
    public ApiResponse<Object> validateVoucher(@RequestBody VoucherValidateRequest request) {
        return ApiResponse.success(voucherService.validateVoucher(request, getCurrentCustomerId()));
    }
}
