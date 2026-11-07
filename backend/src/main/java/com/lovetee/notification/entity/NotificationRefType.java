package com.lovetee.notification.entity;

import java.util.Arrays;

/** notifications.ref_type (CK_notifications_ref_type): which record a notification points to. */
public enum NotificationRefType {
    CUSTOM_REQUEST("custom_request"),
    CUSTOM_INQUIRY("custom_inquiry"),
    INVOICE("invoice"),
    CUSTOMER_VOUCHER("customer_voucher"),
    WALLET_TOPUP("wallet_topup"),
    WALLET_WITHDRAWAL("wallet_withdrawal");

    private final String code;

    NotificationRefType(String code) {
        this.code = code;
    }

    public String getCode() {
        return code;
    }

    public static NotificationRefType fromCode(String code) {
        return Arrays.stream(values()).filter(type -> type.code.equals(code)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown notification ref type: " + code));
    }
}
