package com.lovetee.checkout.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Body of PUT /admin|staff/invoices/{invoiceId}/payment/confirm: the bank's reference of the transfer received. */
@Data
public class ConfirmPaymentRequest {

    @NotBlank(message = "Vui lòng nhập mã giao dịch ngân hàng")
    @Size(max = 100, message = "Mã giao dịch tối đa 100 ký tự")
    private String transferReference;

    /** Amount seen on the bank statement; must equal the transfer the order awaits. */
    @jakarta.validation.constraints.NotNull(message = "Vui lòng nhập số tiền thực nhận")
    @jakarta.validation.constraints.Positive(message = "Số tiền thực nhận phải lớn hơn 0")
    private java.math.BigDecimal receivedAmount;
}
