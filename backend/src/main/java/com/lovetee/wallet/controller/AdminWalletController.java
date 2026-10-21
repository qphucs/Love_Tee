package com.lovetee.wallet.controller;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.wallet.dto.WalletDtos.*;
import com.lovetee.wallet.service.BankAccountService;
import com.lovetee.wallet.service.WalletAdminService;
import com.lovetee.wallet.service.WalletQueryService;
import com.lovetee.wallet.service.WithdrawalService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Ví & giao dịch (admin only): withdrawal requests, top-up orders, a customer's wallet and bank accounts, adjustments. */
@Tag(name = ApiDocGroups.ADMIN_WALLET, description = ApiDocGroups.ADMIN_WALLET_DESC)
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminWalletController {

    private final WithdrawalService withdrawalService;
    private final WalletQueryService queryService;
    private final WalletAdminService adminService;
    private final BankAccountService bankAccountService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Danh sách yêu cầu rút tiền",
            description = "status: pending | approved | completed | rejected | cancelled; keyword: mã LTRUT; số tài khoản đầy đủ.")
    @GetMapping("/wallet/withdrawals")
    public ApiResponse<PageResponse<AdminWithdrawalView>> withdrawals(
            @RequestParam(required = false) String status, @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Long customerId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.success(withdrawalService.search(status, keyword, customerId, page, size));
    }

    @Operation(summary = "Duyệt yêu cầu rút", description = "Chỉ từ chờ duyệt. Ghi người duyệt và báo cho khách.")
    @PutMapping("/wallet/withdrawals/{withdrawalId}/approve")
    public ApiResponse<AdminWithdrawalView> approve(@PathVariable Integer withdrawalId) {
        return new ApiResponse<>(true, "Đã duyệt yêu cầu rút", withdrawalService.approve(securityUtils.getCurrentAccountId(), withdrawalId));
    }

    @Operation(summary = "Xác nhận đã chuyển tiền rút",
            description = "Từ chờ duyệt hoặc đã duyệt; bắt buộc mã giao dịch chuyển khoản của ngân hàng.")
    @PutMapping("/wallet/withdrawals/{withdrawalId}/complete")
    public ApiResponse<AdminWithdrawalView> complete(@PathVariable Integer withdrawalId,
                                                     @Valid @RequestBody CompleteWithdrawalRequest request) {
        return new ApiResponse<>(true, "Đã xác nhận chuyển tiền", withdrawalService.complete(
                securityUtils.getCurrentAccountId(), withdrawalId, request.getTransferReference()));
    }

    @Operation(summary = "Từ chối yêu cầu rút", description = "Bắt buộc lý do; tiền được hoàn lại vào ví của khách.")
    @PutMapping("/wallet/withdrawals/{withdrawalId}/reject")
    public ApiResponse<AdminWithdrawalView> reject(@PathVariable Integer withdrawalId, @Valid @RequestBody RejectRequest request) {
        return new ApiResponse<>(true, "Đã từ chối và hoàn tiền vào ví", withdrawalService.reject(
                securityUtils.getCurrentAccountId(), withdrawalId, request.getReason()));
    }

    @Operation(summary = "Danh sách lệnh nạp",
            description = "status: pending | completed | expired | cancelled | mismatch; late=true: tiền về sau hạn; keyword: mã LTNAP.")
    @GetMapping("/wallet/topups")
    public ApiResponse<PageResponse<AdminTopupView>> topups(
            @RequestParam(required = false) String status, @RequestParam(required = false) Boolean late,
            @RequestParam(required = false) String keyword, @RequestParam(required = false) Long customerId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.success(queryService.topups(status, late, keyword, customerId, page, size));
    }

    @Operation(summary = "Ví của khách hàng", description = "Số dư, tổng nạp / rút, 10 giao dịch gần nhất và tài khoản ngân hàng (số đầy đủ).")
    @GetMapping("/customers/{customerId}/wallet")
    public ApiResponse<CustomerWalletView> customerWallet(@PathVariable Long customerId) {
        return ApiResponse.success(queryService.customerWallet(customerId));
    }

    @Operation(summary = "Điều chỉnh số dư ví",
            description = "Chỉ admin. amount có dấu (+ cộng, − trừ; không làm số dư âm), bắt buộc lý do; ghi sổ ví và báo cho khách.")
    @PostMapping("/customers/{customerId}/wallet/adjust")
    public ApiResponse<CustomerWalletView> adjust(@PathVariable Long customerId, @Valid @RequestBody AdjustRequest request) {
        return new ApiResponse<>(true, "Đã điều chỉnh ví", adminService.adjust(securityUtils.getCurrentAccountId(), customerId, request));
    }

    @Operation(summary = "Tài khoản ngân hàng của khách", description = "Số tài khoản đầy đủ (hoàn tiền chuyển khoản, đối chiếu rút tiền).")
    @GetMapping("/customers/{customerId}/bank-accounts")
    public ApiResponse<List<AdminBankAccountView>> bankAccounts(@PathVariable Long customerId) {
        return ApiResponse.success(bankAccountService.listForAdmin(customerId));
    }

    @Operation(summary = "Xác minh tài khoản ngân hàng của khách", description = "status verified | rejected, sau khi admin đã kiểm tra tên chủ tài khoản.")
    @PutMapping("/customers/{customerId}/bank-accounts/{bankAccountId}/status")
    public ApiResponse<AdminBankAccountView> decide(@PathVariable Long customerId, @PathVariable Integer bankAccountId,
                                                    @Valid @RequestBody BankStatusRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật trạng thái xác minh",
                bankAccountService.decideByAdmin(customerId, bankAccountId, request.getStatus()));
    }
}
