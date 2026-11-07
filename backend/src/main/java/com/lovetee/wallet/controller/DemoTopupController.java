package com.lovetee.wallet.controller;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.wallet.dto.WalletDtos.SimulatePaidRequest;
import com.lovetee.wallet.dto.WalletDtos.TopupView;
import com.lovetee.wallet.service.DemoTopupSimulator;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;

/** "Giả lập đã chuyển khoản": does not exist in the prod profile, and answers 404 unless app.payment.provider=demo. */
@Tag(name = ApiDocGroups.LOVETEE_WALLET)
@RestController
@Profile("!prod")
@RequestMapping("/api/v1/me")
@RequiredArgsConstructor
public class DemoTopupController {

    private final DemoTopupSimulator simulator;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Giả lập đã chuyển khoản (demo)",
            description = "Chỉ khi chạy chế độ demo, không có ở môi trường prod. Gửi một webhook demo có chữ ký qua ĐÚNG luồng webhook thật. "
                    + "amount để trống = đúng số tiền lệnh; số khác → lệnh chuyển sang \"sai số tiền\".")
    @PostMapping("/wallet/topups/{topupId}/simulate-paid")
    public ApiResponse<TopupView> simulatePaid(@PathVariable Integer topupId,
                                               @RequestBody(required = false) SimulatePaidRequest request) {
        return new ApiResponse<>(true, "Đã giả lập chuyển khoản", simulator.simulatePaid(securityUtils.getCurrentCustomerId(),
                topupId, request == null ? null : request.getAmount()));
    }
}
