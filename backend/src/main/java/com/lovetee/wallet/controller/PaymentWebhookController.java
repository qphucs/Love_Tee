package com.lovetee.wallet.controller;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.wallet.dto.WalletDtos.WebhookResult;
import com.lovetee.wallet.service.PaymentWebhookService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.*;

/** Incoming transfers reported by the payment provider. Public URL; every call must pass the provider's verification. */
@Tag(name = ApiDocGroups.LOVETEE_WALLET)
@RestController
@RequestMapping("/api/v1/payments")
@RequiredArgsConstructor
public class PaymentWebhookController {

    private final PaymentWebhookService webhookService;

    @Operation(summary = "Webhook giao dịch chuyển khoản",
            description = "provider: demo | sepay. Không cần đăng nhập nhưng bắt buộc xác thực của cổng (sai → 401, không ghi nhận gì); "
                    + "cổng chưa cấu hình → 501. Mỗi mã giao dịch của cổng chỉ xử lý một lần: gửi lại → 200 duplicate, không cộng ví lần hai. "
                    + "Khớp lệnh nạp theo mã LTNAP trong nội dung; sai số tiền → mismatch (không cộng).")
    @PostMapping("/webhook/{provider}")
    public ApiResponse<WebhookResult> webhook(@PathVariable String provider, @RequestHeader HttpHeaders headers,
                                              @RequestBody(required = false) String rawBody) {
        WebhookResult result = webhookService.handle(provider, headers, rawBody);
        return new ApiResponse<>(true, result.duplicate() ? "Giao dịch đã được ghi nhận trước đó" : "Đã ghi nhận giao dịch", result);
    }
}
