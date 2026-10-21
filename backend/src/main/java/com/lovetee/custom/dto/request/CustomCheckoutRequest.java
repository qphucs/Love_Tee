package com.lovetee.custom.dto.request;

import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * Body of POST /custom-requests/{id}/checkout-preview and /invoice.
 * The receiver is an address of the customer's book (addressId) or typed in (same as the cart checkout);
 * the receiver is required for /invoice and optional for the preview.
 */
@Data
public class CustomCheckoutRequest {

    /** An address of the customer's book; when given, the receiver fields below are taken from it. */
    private Long addressId;

    @Size(max = 100, message = "Tên người nhận tối đa 100 ký tự")
    private String receiverName;

    @Size(max = 20, message = "Số điện thoại tối đa 20 ký tự")
    private String receiverPhone;

    @Size(max = 500, message = "Địa chỉ tối đa 500 ký tự")
    private String receiverFullAddress;

    /** "cod" (the rest on delivery) or "wallet" (the wallet pays everything) for custom requests. */
    private String paymentMethod;

    /** Part paid from Ví LoveTee (VND, empty = 0). */
    private java.math.BigDecimal walletAmount;

    /** Optional voucher code (issued voucher or public code), checked like the cart checkout. */
    @Size(max = 50, message = "Mã voucher tối đa 50 ký tự")
    private String voucherCode;

    @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự")
    private String note;
}
