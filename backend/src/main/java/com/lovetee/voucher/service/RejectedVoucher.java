package com.lovetee.voucher.service;

/** A voucher code refused for an order, with the reason shown to the customer. */
public record RejectedVoucher(String code, String message) {
}
