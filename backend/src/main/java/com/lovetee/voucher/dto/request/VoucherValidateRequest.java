package com.lovetee.voucher.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;

/** Body of POST /vouchers/validate. The couple is taken from the signed-in customer, never from the client. */
@Data
public class VoucherValidateRequest {

    @NotBlank(message = "Vui lòng nhập mã voucher")
    @Size(max = 50, message = "Mã voucher tối đa 50 ký tự")
    private String code;

    @NotNull(message = "Thiếu giá trị đơn hàng")
    @DecimalMin(value = "0", message = "Giá trị đơn hàng không được âm")
    private BigDecimal subtotalAmount;

    @DecimalMin(value = "0", message = "Phí vận chuyển không được âm")
    private BigDecimal shippingFee;
}
