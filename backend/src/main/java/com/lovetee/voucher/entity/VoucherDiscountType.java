package com.lovetee.voucher.entity;

import java.util.Arrays;

/** vouchers.discount_type (CK_vouchers_discount_type). */
public enum VoucherDiscountType {
    PERCENT("percent", "Giảm %"),
    FIXED("fixed", "Giảm tiền"),
    FREE_SHIPPING("free_shipping", "Miễn phí ship"),
    GIFT("gift", "Quà tặng");

    private final String code;
    private final String label;

    VoucherDiscountType(String code, String label) {
        this.code = code;
        this.label = label;
    }

    public String getCode() {
        return code;
    }

    public String getLabel() {
        return label;
    }

    /** percent and fixed reduce the goods price; only one of them per invoice. */
    public boolean reducesGoods() {
        return this == PERCENT || this == FIXED;
    }

    public static VoucherDiscountType fromCode(String code) {
        return Arrays.stream(values()).filter(type -> type.code.equals(code)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown discount type: " + code));
    }

    public static boolean isValid(String code) {
        return Arrays.stream(values()).anyMatch(type -> type.code.equals(code));
    }
}
