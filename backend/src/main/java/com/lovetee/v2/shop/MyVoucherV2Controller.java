package com.lovetee.v2.shop;

import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.v2.common.V2Page;
import com.lovetee.v2.common.V2Paging;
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

/** API v2: the customer's voucher wallet and the check of a typed code. */
@Tag(name = ApiDocGroups.WALLET, description = ApiDocGroups.WALLET_DESC)
@RestController
@RequestMapping(ApiVersion.V2)
@RequiredArgsConstructor
public class MyVoucherV2Controller {

    private final VoucherService voucherService;
    private final SecurityUtils securityUtils;

    /**
     * Own vouchers and those of the active couple. status: available (soonest expiry first) | used (latest first) |
     * expired; empty = all, newest first.
     */
    @Operation(summary = "Ví voucher của tôi",
            description = "Phân trang; status: available | used | expired; group: discount | shipping | gift. v1: GET /me/vouchers")
    @GetMapping("/me/vouchers")
    public V2Page<MyVoucherResponse> wallet(@RequestParam(required = false) String status,
                                            @RequestParam(required = false) String group,
                                            @RequestParam(defaultValue = "0") int page,
                                            @RequestParam(defaultValue = "10") int size) {
        V2Paging paging = V2Paging.of(page, size);
        return V2Page.slice(voucherService.getMyVouchers(securityUtils.getCurrentCustomerId().intValue(), status, group), paging);
    }

    /** Whether a code can be used for an order of this amount and the discount it gives (nothing is saved). */
    @Operation(summary = "Kiểm tra mã voucher",
            description = "Mã không dùng được vẫn 200 với valid = false. v1: POST /vouchers/validate")
    @PostMapping("/vouchers/actions/validate")
    public VoucherValidateResponse validate(@Valid @RequestBody VoucherValidateRequest request) {
        return voucherService.validate(securityUtils.getCurrentCustomerId().intValue(), request);
    }
}
