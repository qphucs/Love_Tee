package com.lovetee.checkout;

import com.lovetee.checkout.dto.InvoiceRefundDtos.AdminRefundView;
import com.lovetee.checkout.dto.InvoiceRefundDtos.CompleteRefundRequest;
import com.lovetee.checkout.service.InvoiceRefundService;
import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@Tag(name = ApiDocGroups.ADMIN_WALLET, description = ApiDocGroups.ADMIN_WALLET_DESC)
@RestController
@RequestMapping("/api/v1/admin/refunds")
@RequiredArgsConstructor
public class AdminRefundController {

    private final InvoiceRefundService refundService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Phiếu hoàn tiền của đơn online",
            description = "status: pending (chờ shop chuyển khoản về ngân hàng của khách) | completed; trống = tất cả. Mới nhất trước.")
    @GetMapping
    public ApiResponse<PageResponse<AdminRefundView>> list(@RequestParam(required = false) String status,
                                                           @RequestParam(defaultValue = "0") int page,
                                                           @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.success(refundService.search(status, page, size));
    }

    @Operation(summary = "Chi tiết một phiếu hoàn tiền",
            description = "Tài khoản nhận đầy đủ, nội dung chuyển khoản gợi ý và mã QR VietQR (phiếu đang chờ chuyển khoản).")
    @GetMapping("/{refundId}")
    public ApiResponse<AdminRefundView> get(@PathVariable Integer refundId) {
        return ApiResponse.success(refundService.get(refundId));
    }

    @Operation(summary = "Đã chuyển khoản hoàn tiền",
            description = "Phiếu đang chờ: shop đã chuyển tay về tài khoản của khách, nhập mã giao dịch ngân hàng (mỗi mã dùng một lần). Khách được báo.")
    @PutMapping("/{refundId}/complete")
    public ApiResponse<AdminRefundView> complete(@PathVariable Integer refundId, @Valid @RequestBody CompleteRefundRequest request) {
        return new ApiResponse<>(true, "Đã ghi nhận chuyển khoản hoàn tiền",
                refundService.complete(securityUtils.getCurrentAccountId(), refundId, request.getTransferReference()));
    }
}
