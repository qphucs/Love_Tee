package com.lovetee.voucher.entity;

import java.util.Arrays;

/** vouchers.channel (CK_vouchers_channel): where a voucher can be used. */
public enum VoucherChannel {
    ALL("all", "Online và tại cửa hàng"),
    ONLINE("online", "Chỉ mua online"),
    POS("pos", "Chỉ tại cửa hàng");

    private final String code;
    private final String label;

    VoucherChannel(String code, String label) {
        this.code = code;
        this.label = label;
    }

    public String getCode() {
        return code;
    }

    public String getLabel() {
        return label;
    }

    /** The voucher can be used in this order channel (online | pos). */
    public boolean allows(VoucherChannel orderChannel) {
        return this == ALL || this == orderChannel;
    }

    public static VoucherChannel fromCode(String code) {
        return Arrays.stream(values()).filter(channel -> channel.code.equals(code)).findFirst().orElse(ALL);
    }

    public static boolean isValid(String code) {
        return Arrays.stream(values()).anyMatch(channel -> channel.code.equals(code));
    }
}
