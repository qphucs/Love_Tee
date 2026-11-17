package com.lovetee.wallet.controller;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.wallet.dto.WalletDtos.*;
import com.lovetee.wallet.service.TopupService;
import com.lovetee.wallet.service.WalletQueryService;
import com.lovetee.wallet.service.WithdrawalService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

/**
 * Ví LoveTee of the signed-in customer (or admin, through their customer profile): balance, history, top-up by bank
 * transfer, withdrawal to an own verified bank account, spending statistics. The customer always comes from the
 * token; another customer's order answers 404.
 */
@Tag(name = ApiDocGroups.LOVETEE_WALLET, description = ApiDocGroups.LOVETEE_WALLET_DESC)
@RestController
@RequestMapping("/api/v1/me")
@RequiredArgsConstructor
public class MyWalletController {

    private final WalletQueryService queryService;
    private final TopupService topupService;
    private final WithdrawalService withdrawalService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Tổng quan ví",
            description = "Số dư, tổng đã nạp, tổng đã rút, yêu cầu rút đang chờ, lệnh nạp đang chờ và các giới hạn (hiện cạnh ô nhập).")
    @GetMapping("/wallet")
    public ApiResponse<WalletOverview> overview() {
        return ApiResponse.success(queryService.overview(customerId()));
    }

    @Operation(summary = "Lịch sử giao dịch ví",
            description = "Mới nhất trước. type: topup | withdraw | withdraw_reversal | payment_out | payment_reversal | refund_in | admin_adjust; from / to: yyyy-MM-dd (gồm cả hai ngày).")
    @GetMapping("/wallet/transactions")
    public ApiResponse<PageResponse<TransactionView>> transactions(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(queryService.transactions(customerId(), type, from, to, page, size));
    }

    // ---------------------------------------------------------------- top-up

    @Operation(summary = "Tạo lệnh nạp tiền",
            description = "amount 10.000 – 50.000.000 ₫, bội số 1.000; tối đa 3 lệnh chờ cùng lúc (409). Trả về tài khoản nhận, số tiền, "
                    + "nội dung chuyển khoản = mã LTNAP000123, ảnh QR và hạn 30 phút. 409 khi shop chưa khai báo tài khoản nhận.")
    @PostMapping("/wallet/topups")
    public ApiResponse<TopupView> createTopup(@Valid @RequestBody TopupRequest request) {
        return new ApiResponse<>(true, "Đã tạo lệnh nạp", topupService.create(customerId(), request.getAmount()));
    }

    @Operation(summary = "Danh sách lệnh nạp", description = "Mới nhất trước, có phân trang.")
    @GetMapping("/wallet/topups")
    public ApiResponse<PageResponse<TopupView>> topups(@RequestParam(defaultValue = "0") int page,
                                                       @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(topupService.list(customerId(), page, size));
    }

    @Operation(summary = "Chi tiết lệnh nạp",
            description = "Màn hình nạp hỏi lại mỗi 5 giây để biết tiền đã về. Lệnh của khách khác → 404.")
    @GetMapping("/wallet/topups/{topupId}")
    public ApiResponse<TopupView> topup(@PathVariable Integer topupId) {
        return ApiResponse.success(topupService.get(customerId(), topupId));
    }

    @Operation(summary = "Huỷ lệnh nạp", description = "Chỉ khi đang chờ chuyển khoản. Tiền vẫn chuyển tới sau đó vẫn được cộng (đánh dấu chuyển sau hạn).")
    @PutMapping("/wallet/topups/{topupId}/cancel")
    public ApiResponse<TopupView> cancelTopup(@PathVariable Integer topupId) {
        return new ApiResponse<>(true, "Đã huỷ lệnh nạp", topupService.cancel(customerId(), topupId));
    }

    // ---------------------------------------------------------------- withdrawal

    @Operation(summary = "Yêu cầu rút tiền",
            description = "Bắt buộc mật khẩu hiện tại. Tối thiểu 50.000 ₫, bội số 1.000, không quá số dư; tối đa 3 lần (429) và 20.000.000 ₫ mỗi ngày; "
                    + "chỉ về tài khoản ngân hàng của chính mình đã xác minh. Ví bị trừ ngay; phí 0 ₫.")
    @PostMapping("/wallet/withdrawals")
    public ApiResponse<WithdrawalView> withdraw(@Valid @RequestBody WithdrawalRequest request) {
        return new ApiResponse<>(true, "Đã gửi yêu cầu rút tiền",
                withdrawalService.create(securityUtils.getCurrentAccountId(), customerId(), request));
    }

    @Operation(summary = "Danh sách yêu cầu rút", description = "Mới nhất trước; số tài khoản chỉ hiện ****6789.")
    @GetMapping("/wallet/withdrawals")
    public ApiResponse<PageResponse<WithdrawalView>> withdrawals(@RequestParam(defaultValue = "0") int page,
                                                                 @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(withdrawalService.list(customerId(), page, size));
    }

    @Operation(summary = "Huỷ yêu cầu rút", description = "Chỉ khi đang chờ duyệt; tiền được hoàn lại vào ví ngay.")
    @PutMapping("/wallet/withdrawals/{withdrawalId}/cancel")
    public ApiResponse<WithdrawalView> cancelWithdrawal(@PathVariable Integer withdrawalId) {
        return new ApiResponse<>(true, "Đã huỷ yêu cầu rút, tiền đã về ví",
                withdrawalService.cancel(securityUtils.getCurrentAccountId(), customerId(), withdrawalId));
    }

    // ---------------------------------------------------------------- spending

    @Operation(summary = "Thống kê chi tiêu",
            description = "Đơn đã thanh toán đủ, không huỷ / hoàn tiền: số đơn, tổng chi, trung bình, tiết kiệm nhờ voucher, tỷ lệ theo phương thức "
                    + "(kể cả ví) và 12 tháng gần nhất. Nạp / rút ví không tính là chi tiêu. from / to: yyyy-MM-dd, để trống = từ trước đến nay.")
    @GetMapping("/spending")
    public ApiResponse<SpendingView> spending(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ApiResponse.success(queryService.spending(customerId(), from, to));
    }

    private Long customerId() {
        return securityUtils.getCurrentCustomerId();
    }
}
