package com.lovetee.checkout.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Body of PUT /admin/invoices/{invoiceId}/status and PUT /staff/invoices/{invoiceId}/status (API contract 14.3). */
@Data
public class InvoiceStatusUpdateRequest {

    @NotBlank(message = "Vui lòng chọn trạng thái mới")
    private String invoiceStatus;

    /** Required when cancelling or refunding. */
    @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự")
    private String note;

    /** Required to move an online order to shipping: a carrier code or name (shippingCarriers of the invoice detail). */
    @Size(max = 100, message = "Đơn vị vận chuyển tối đa 100 ký tự")
    private String carrierName;

    /** Ignored: the tracking code is generated when the order moves to shipping. Kept for older clients. */
    @Size(max = 100, message = "Mã vận đơn tối đa 100 ký tự")
    private String trackingCode;

    /**
     * Refund (admin): wallet = "Hoàn vào ví", bank_transfer = "Chuyển khoản" to refundBankAccountId (a verified account
     * of the customer) with the bank's refundTransferReference. The part paid from the wallet always returns to it.
     */
    private String refundMethod;

    private Integer refundBankAccountId;

    @Size(max = 100, message = "Mã giao dịch hoàn tiền tối đa 100 ký tự")
    private String refundTransferReference;
}
