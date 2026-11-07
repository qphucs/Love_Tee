package com.lovetee.payment;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.lovetee.common.apidoc.ApiFlag;
@Tag(name = ApiDocGroups.CART, description = ApiDocGroups.CART_DESC)
@RestController @RequestMapping("/api/v1")
public class PaymentController {
    @Operation(summary = "Ghi nhận thanh toán COD",
            description = "Chưa có nghiệp vụ: trả null. Thanh toán hiện xử lý trong luồng đặt đơn và đổi trạng thái.")
    @ApiFlag("stub")
    @PostMapping("/payment-transactions/cod") public ApiResponse<Object> cod() { return ApiResponse.success(null); }
    @Operation(summary = "Ghi nhận chuyển khoản",
            description = "Chưa có nghiệp vụ: trả null.")
    @ApiFlag("stub")
    @PostMapping("/payment-transactions/bank-transfer") public ApiResponse<Object> bankTransfer() { return ApiResponse.success(null); }
}
