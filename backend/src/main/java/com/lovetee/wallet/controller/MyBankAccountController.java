package com.lovetee.wallet.controller;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.wallet.bank.BankCatalog;
import com.lovetee.wallet.dto.WalletDtos.*;
import com.lovetee.wallet.service.BankAccountService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.concurrent.TimeUnit;

/** Bank accounts linked by the signed-in customer, and the public list of banks. Numbers are always masked here. */
@Tag(name = ApiDocGroups.LOVETEE_WALLET)
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class MyBankAccountController {

    private final BankAccountService bankAccountService;
    private final BankCatalog bankCatalog;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Danh sách ngân hàng", description = "Mã, BIN, tên ngắn và tên đầy đủ (danh sách VietQR / NAPAS). Không cần đăng nhập.")
    @GetMapping("/banks")
    public ResponseEntity<ApiResponse<List<BankView>>> banks() {
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(1, TimeUnit.DAYS).cachePublic())
                .body(ApiResponse.success(bankCatalog.all().stream()
                        .map(bank -> new BankView(bank.code(), bank.bin(), bank.shortName(), bank.name())).toList()));
    }

    @Operation(summary = "Tài khoản ngân hàng của tôi", description = "Mặc định trước; số tài khoản chỉ hiện ****6789.")
    @GetMapping("/me/bank-accounts")
    public ApiResponse<List<BankAccountView>> list() {
        return ApiResponse.success(bankAccountService.list(customerId()));
    }

    @Operation(summary = "Liên kết tài khoản ngân hàng",
            description = "Bắt buộc mật khẩu hiện tại. Số tài khoản 6–19 chữ số; tên chủ tài khoản bắt buộc (lưu IN HOA KHÔNG DẤU, không cần trùng họ tên hồ sơ; admin kiểm tra khi xác minh); "
                    + "tối đa 5 tài khoản; trùng ngân hàng + số → 409. Tài khoản đầu tiên là mặc định; trạng thái chờ xác minh.")
    @PostMapping("/me/bank-accounts")
    public ApiResponse<BankAccountView> add(@Valid @RequestBody BankAccountRequest request) {
        return new ApiResponse<>(true, "Đã liên kết tài khoản, đang chờ xác minh",
                bankAccountService.add(securityUtils.getCurrentAccountId(), customerId(), request));
    }

    @Operation(summary = "Đặt tài khoản mặc định", description = "Luôn có đúng một tài khoản mặc định.")
    @PutMapping("/me/bank-accounts/{bankAccountId}/default")
    public ApiResponse<BankAccountView> setDefault(@PathVariable Integer bankAccountId) {
        return new ApiResponse<>(true, "Đã đặt làm tài khoản mặc định", bankAccountService.setDefault(customerId(), bankAccountId));
    }

    @Operation(summary = "Gỡ tài khoản ngân hàng",
            description = "isActive=false + bắt buộc mật khẩu hiện tại. Gỡ mềm; tài khoản kế tiếp thành mặc định. Yêu cầu rút đã gửi vẫn giữ thông tin cũ. "
                    + "Muốn dùng lại thì liên kết lại.")
    @PutMapping("/me/bank-accounts/{bankAccountId}/status")
    public ApiResponse<Void> remove(@PathVariable Integer bankAccountId, @Valid @RequestBody RemoveBankAccountRequest request) {
        bankAccountService.remove(securityUtils.getCurrentAccountId(), customerId(), bankAccountId, request.getCurrentPassword());
        return new ApiResponse<>(true, "Đã gỡ tài khoản ngân hàng", null);
    }

    @Operation(summary = "Giả lập kết quả xác minh (demo)",
            description = "status verified | rejected. Chỉ ngoài môi trường prod (404 ở prod); thật sự sẽ do cổng thanh toán hoặc admin xác minh.")
    @PutMapping("/me/bank-accounts/{bankAccountId}/verification")
    public ApiResponse<BankAccountView> simulateVerification(@PathVariable Integer bankAccountId,
                                                             @Valid @RequestBody BankStatusRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật trạng thái xác minh",
                bankAccountService.simulateVerification(customerId(), bankAccountId, request.getStatus()));
    }

    private Long customerId() {
        return securityUtils.getCurrentCustomerId();
    }
}
