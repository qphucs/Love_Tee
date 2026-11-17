package com.lovetee.couple.entity;

/**
 * couples.status (CK_couples_status).
 * pending: invitation waiting for an answer (7 days); active: together since paired_at;
 * declined / cancelled / expired: the invitation ended; archived: a member left the couple (ended_at).
 */
public enum CoupleStatus {
    PENDING("pending"),
    ACTIVE("active"),
    DECLINED("declined"),
    CANCELLED("cancelled"),
    EXPIRED("expired"),
    ARCHIVED("archived");

    private final String code;

    CoupleStatus(String code) {
        this.code = code;
    }

    public String getCode() {
        return code;
    }

    public boolean is(String status) {
        return code.equals(status);
    }
}
