package com.lovetee.voucher.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.voucher.dto.VoucherDTO.*;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CustomerVoucherController {

    private final VoucherService voucherService;
    private final SecurityUtils securityUtils;

    /** customer_vouchers.customer_id is INT, the voucher module works with Integer ids. */
    private Integer currentCustomerId() {
        return securityUtils.getCurrentCustomerId().intValue();
    }

    @GetMapping("/me/vouchers")
    public ApiResponse<Object> getMyVouchers(@RequestParam(required = false) String status) {
        return ApiResponse.success(voucherService.getMyVouchers(currentCustomerId(), status));
    }

    @GetMapping("/vouchers/available")
    public ApiResponse<Object> getAvailableVouchers(
            @RequestParam BigDecimal subtotalAmount,
            @RequestParam(required = false) Integer coupleId) {
        return ApiResponse.success(voucherService.getAvailableVouchers(currentCustomerId(), subtotalAmount, coupleId));
    }

    @PostMapping("/vouchers/validate")
    public ApiResponse<Object> validateVoucher(@RequestBody VoucherValidateRequest request) {
        return ApiResponse.success(voucherService.validateVoucher(request, currentCustomerId()));
    }
}
