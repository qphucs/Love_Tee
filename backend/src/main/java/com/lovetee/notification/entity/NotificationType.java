package com.lovetee.notification.entity;

import java.util.Arrays;

/** notifications.type (CK_notifications_type). */
public enum NotificationType {
    CUSTOM_SUBMITTED("custom_submitted"),
    CUSTOM_RESUBMITTED("custom_resubmitted"),
    CUSTOM_APPROVED("custom_approved"),
    CUSTOM_REVISION_REQUIRED("custom_revision_required"),
    CUSTOM_REJECTED("custom_rejected"),
    CUSTOM_PRINTING("custom_printing"),
    CUSTOM_COMPLETED("custom_completed"),
    CUSTOM_EXPIRED("custom_expired"),
    CUSTOM_CANCELLED("custom_cancelled"),
    INVOICE_STATUS("invoice_status"),
    MILESTONE_REWARD("milestone_reward"),
    SYSTEM("system"),
    /** Ví LoveTee: top-up credited, withdrawal processed, refund into the wallet, adjustment. */
    WALLET("wallet");

    private final String code;

    NotificationType(String code) {
        this.code = code;
    }

    public String getCode() {
        return code;
    }

    public static NotificationType fromCode(String code) {
        return Arrays.stream(values()).filter(type -> type.code.equals(code)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown notification type: " + code));
    }
}
