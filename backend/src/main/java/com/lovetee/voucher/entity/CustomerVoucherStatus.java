package com.lovetee.voucher.entity;

/** customer_vouchers.status (CK_customer_vouchers_status). */
public enum CustomerVoucherStatus {
    AVAILABLE("available"),
    USED("used"),
    EXPIRED("expired"),
    /** Voided: couple broke up, or the record of a public code whose invoice was cancelled. */
    CANCELLED("cancelled");

    private final String code;

    CustomerVoucherStatus(String code) {
        this.code = code;
    }

    public String getCode() {
        return code;
    }

    public boolean is(String status) {
        return code.equals(status);
    }
}
