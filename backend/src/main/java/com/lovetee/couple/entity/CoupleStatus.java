package com.lovetee.couple.entity;

/**
 * couples.status (CK_couples_status).
 * pending: waiting for the invited partner; active: two people together; archived: declined, cancelled,
 * expired invitation or a member left.
 */
public enum CoupleStatus {
    PENDING("pending"),
    ACTIVE("active"),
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
