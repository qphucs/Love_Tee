package com.lovetee.voucher.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.voucher.dto.VoucherDTO.*;
import com.lovetee.voucher.service.VoucherService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/vouchers")
public class AdminVoucherController {

    @Autowired
    private VoucherService voucherService;

    @GetMapping
    public ApiResponse<Object> getVouchers(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Boolean isActive,
            @RequestParam(required = false) String discountType) {
        return ApiResponse.success(voucherService.getAdminVouchers(keyword, isActive, discountType));
    }

    @PostMapping
    public ApiResponse<Object> createVoucher(@RequestBody VoucherCreateRequest request) {
        return ApiResponse.success(voucherService.createVoucher(request));
    }

    @PutMapping("/{voucherId}")
    public ApiResponse<Object> updateVoucher(@PathVariable Integer voucherId, @RequestBody VoucherUpdateRequest request) {
        return ApiResponse.success(voucherService.updateVoucher(voucherId, request));
    }

    @PutMapping("/{voucherId}/status")
    public ApiResponse<Object> updateVoucherStatus(@PathVariable Integer voucherId, @RequestBody VoucherStatusRequest request) {
        voucherService.updateVoucherStatus(voucherId, request.getIsActive());
        return ApiResponse.success(null);
    }
}
