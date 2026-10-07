package com.lovetee.voucher.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.voucher.dto.request.VoucherValidateRequest;
import com.lovetee.voucher.dto.response.AvailableVoucherResponse;
import com.lovetee.voucher.dto.response.MyVoucherResponse;
import com.lovetee.voucher.dto.response.VoucherValidateResponse;
import com.lovetee.voucher.service.VoucherService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;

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

    /** status: available | used | expired (empty = all). Own vouchers and those of the active couple. */
    @GetMapping("/me/vouchers")
    public ApiResponse<List<MyVoucherResponse>> getMyVouchers(@RequestParam(required = false) String status) {
        return ApiResponse.success(voucherService.getMyVouchers(currentCustomerId(), status));
    }

    @GetMapping("/vouchers/available")
    public ApiResponse<List<AvailableVoucherResponse>> getAvailableVouchers(
            @RequestParam BigDecimal subtotalAmount,
            @RequestParam(required = false) BigDecimal shippingFee) {
        return ApiResponse.success(voucherService.getAvailable(currentCustomerId(), subtotalAmount,
                shippingFee == null ? BigDecimal.ZERO : shippingFee));
    }

    @PostMapping("/vouchers/validate")
    public ApiResponse<VoucherValidateResponse> validateVoucher(@Valid @RequestBody VoucherValidateRequest request) {
        return ApiResponse.success(voucherService.validate(currentCustomerId(), request));
    }
}
