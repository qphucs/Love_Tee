package com.lovetee.custom.dto.request;

import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * Body of POST /custom-requests/{id}/checkout-preview and /invoice.
 * The project has no address book yet, so the receiver is typed in (same as the cart checkout);
 * the receiver fields are required for /invoice and optional for the preview.
 */
@Data
public class CustomCheckoutRequest {

    @Size(max = 100, message = "Tên người nhận tối đa 100 ký tự")
    private String receiverName;

    @Size(max = 20, message = "Số điện thoại tối đa 20 ký tự")
    private String receiverPhone;

    @Size(max = 500, message = "Địa chỉ tối đa 500 ký tự")
    private String receiverFullAddress;

    /** Only "cod" for custom requests. */
    private String paymentMethod;

    /** Optional voucher code (issued voucher or public code), checked like the cart checkout. */
    @Size(max = 50, message = "Mã voucher tối đa 50 ký tự")
    private String voucherCode;

    @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự")
    private String note;
}
