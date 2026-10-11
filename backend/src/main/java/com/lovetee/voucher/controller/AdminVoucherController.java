package com.lovetee.voucher.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.voucher.dto.request.VoucherStatusRequest;
import com.lovetee.voucher.dto.request.VoucherUpsertRequest;
import com.lovetee.voucher.dto.response.AdminVoucherDtos.VoucherDetail;
import com.lovetee.voucher.dto.response.AdminVoucherDtos.VoucherInvoice;
import com.lovetee.voucher.dto.response.AdminVoucherResponse;
import com.lovetee.voucher.dto.response.AdminVoucherStatsResponse;
import com.lovetee.voucher.service.AdminVoucherService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

/** Voucher administration (admin only). */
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
            @RequestParam(required = false) Boolean isCoupleOnly,
            @RequestParam(required = false) String state,
            @RequestParam(required = false) String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminVoucherService.search(keyword, isActive, discountType, isPublic, isCoupleOnly,
                state, sort, page, size));
    }

    @GetMapping("/stats")
    public ApiResponse<AdminVoucherStatsResponse> getStats() {
        return ApiResponse.success(adminVoucherService.stats());
    }

    /** The voucher and its usage (issued, invoices, money saved). */
    @GetMapping("/{voucherId}")
    public ApiResponse<VoucherDetail> getVoucher(@PathVariable Integer voucherId) {
        return ApiResponse.success(adminVoucherService.get(voucherId));
    }

    @GetMapping("/{voucherId}/invoices")
    public ApiResponse<PageResponse<VoucherInvoice>> getInvoices(@PathVariable Integer voucherId,
                                                                @RequestParam(defaultValue = "0") int page,
                                                                @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminVoucherService.invoices(voucherId, page, size));
    }

    @PostMapping
    public ApiResponse<AdminVoucherResponse> createVoucher(@Valid @RequestBody VoucherUpsertRequest request) {
        AdminVoucherResponse voucher = adminVoucherService.create(request);
        return new ApiResponse<>(true, "Đã tạo voucher " + voucher.code(), voucher);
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
