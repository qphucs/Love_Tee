package com.lovetee.pos;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.pos.dto.PosReturnDtos.OnlineReturnRequest;
import com.lovetee.pos.dto.PosReturnDtos.OnlineReturnable;
import com.lovetee.pos.service.OnlineReturnService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

/** Returns of online orders, item by item (admin): what can come back, and recording goods received back. */
@Tag(name = ApiDocGroups.ADMIN_WALLET, description = ApiDocGroups.ADMIN_WALLET_DESC)
@RestController
@RequestMapping("/api/v1/admin/invoices/{invoiceId}")
@RequiredArgsConstructor
public class AdminOnlineReturnController {

    private final OnlineReturnService onlineReturnService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Hàng có thể trả của đơn online",
            description = "Từng dòng: đã giao, đã trả, còn trả được, giá trị một món (đã chia giảm giá và phí in). Hạn "
                    + OnlineReturnService.RETURN_DAYS + " ngày kể từ khi giao.")
    @GetMapping("/returnable")
    public ApiResponse<OnlineReturnable> returnable(@PathVariable Long invoiceId) {
        return ApiResponse.success(onlineReturnService.returnable(invoiceId));
    }

    @Operation(summary = "Nhận hàng trả của đơn online",
            description = "lines [{ invoiceDetailId, quantity, defective }], reason, refundMethod wallet | bank_transfer "
                    + "(refundBankAccountId, refundTransferReference tuỳ chọn), refundShipping (chỉ khi shopFault), shopFault "
                    + "(bắt buộc với áo in riêng). Hàng lỗi bị huỷ, còn lại về kho.")
    @PostMapping("/returns")
    public ApiResponse<OnlineReturnable> create(@PathVariable Long invoiceId, @Valid @RequestBody OnlineReturnRequest request) {
        return new ApiResponse<>(true, "Đã nhận hàng trả và hoàn tiền",
                onlineReturnService.createReturn(securityUtils.getCurrentUser(), invoiceId, request));
    }
}
