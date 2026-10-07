package com.lovetee.voucher.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.voucher.dto.request.VoucherStatusRequest;
import com.lovetee.voucher.dto.request.VoucherUpsertRequest;
import com.lovetee.voucher.dto.response.AdminVoucherResponse;
import com.lovetee.voucher.dto.response.AdminVoucherStatsResponse;
import com.lovetee.voucher.service.AdminVoucherService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

/** Voucher administration. Reads: admin area; writes: manager and admin (SecurityConfig). */
@RestController
@RequestMapping("/api/v1/admin/vouchers")
@RequiredArgsConstructor
public class AdminVoucherController {

    private final AdminVoucherService adminVoucherService;

    @GetMapping
    public ApiResponse<PageResponse<AdminVoucherResponse>> getVouchers(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Boolean isActive,
            @RequestParam(required = false) String discountType,
            @RequestParam(required = false) Boolean isPublic,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminVoucherService.search(keyword, isActive, discountType, isPublic, page, size));
    }

    @GetMapping("/stats")
    public ApiResponse<AdminVoucherStatsResponse> getStats() {
        return ApiResponse.success(adminVoucherService.stats());
    }

    @GetMapping("/{voucherId}")
    public ApiResponse<AdminVoucherResponse> getVoucher(@PathVariable Integer voucherId) {
        return ApiResponse.success(adminVoucherService.get(voucherId));
    }

    @PostMapping
    public ApiResponse<AdminVoucherResponse> createVoucher(@Valid @RequestBody VoucherUpsertRequest request) {
        return new ApiResponse<>(true, "Đã tạo voucher", adminVoucherService.create(request));
    }

    @PutMapping("/{voucherId}")
    public ApiResponse<AdminVoucherResponse> updateVoucher(@PathVariable Integer voucherId,
                                                           @Valid @RequestBody VoucherUpsertRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật voucher", adminVoucherService.update(voucherId, request));
    }

    @PutMapping("/{voucherId}/status")
    public ApiResponse<AdminVoucherResponse> updateVoucherStatus(@PathVariable Integer voucherId,
                                                                 @Valid @RequestBody VoucherStatusRequest request) {
        AdminVoucherResponse voucher = adminVoucherService.setStatus(voucherId, request.getIsActive());
        return new ApiResponse<>(true, request.getIsActive() ? "Đã bật voucher" : "Đã tắt voucher", voucher);
    }
}
