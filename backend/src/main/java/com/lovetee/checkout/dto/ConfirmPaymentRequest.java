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
}
