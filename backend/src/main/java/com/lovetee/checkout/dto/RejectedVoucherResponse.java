package com.lovetee.checkout.dto;

/** A voucher code that cannot be used for this order, with the reason (checkout preview). */
public record RejectedVoucherResponse(String code, String message) {
}
