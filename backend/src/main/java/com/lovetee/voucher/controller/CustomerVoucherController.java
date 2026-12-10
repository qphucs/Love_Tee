package com.lovetee.voucher.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.voucher.dto.request.VoucherValidateRequest;
import com.lovetee.voucher.dto.response.MyVoucherResponse;
import com.lovetee.voucher.dto.response.VoucherValidateResponse;
import com.lovetee.voucher.service.VoucherService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@Tag(name = ApiDocGroups.WALLET, description = ApiDocGroups.WALLET_DESC)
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

    /** status: available | used | expired (empty = all). Own vouchers and those of the active couple. Paged. */
    @Operation(summary = "Ví voucher của tôi",
            description = "status: available | used | expired (trống = tất cả); group: discount | shipping | gift. Gồm voucher của mình và của cặp đôi đang hoạt động. Phân trang.")
    @GetMapping("/me/vouchers")
    public ApiResponse<PageResponse<MyVoucherResponse>> getMyVouchers(@RequestParam(required = false) String status,
                                                                      @RequestParam(required = false) String group,
                                                                      @RequestParam(defaultValue = "0") int page,
                                                                      @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(PageResponse.slice(voucherService.getMyVouchers(currentCustomerId(), status, group), page, size));
    }

    @Operation(summary = "Kiểm tra mã voucher",
            description = "Cho biết mã có dùng được với số tiền đơn hay không, và giảm bao nhiêu.")
    @PostMapping("/vouchers/validate")
    public ApiResponse<VoucherValidateResponse> validateVoucher(@Valid @RequestBody VoucherValidateRequest request) {
        return ApiResponse.success(voucherService.validate(currentCustomerId(), request));
    }
}
