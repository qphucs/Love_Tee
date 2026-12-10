package com.lovetee.voucher.entity;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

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

    /**
     * Group shown to customers and used by the filters: discount ("Giảm giá đơn hàng": percent, fixed), shipping
     * ("Miễn phí vận chuyển"), gift ("Quà tặng"). An order uses at most one voucher of each group.
     */
    public Group group() {
        return switch (this) {
            case PERCENT, FIXED -> Group.DISCOUNT;
            case FREE_SHIPPING -> Group.SHIPPING;
            case GIFT -> Group.GIFT;
        };
    }

    public enum Group {
        DISCOUNT("discount", "Giảm giá đơn hàng"),
        SHIPPING("shipping", "Miễn phí vận chuyển"),
        GIFT("gift", "Quà tặng");

        private final String code;
        private final String label;

        Group(String code, String label) {
            this.code = code;
            this.label = label;
        }

        public String getCode() {
            return code;
        }

        public String getLabel() {
            return label;
        }

        /** The discount types of the group. */
        public List<String> typeCodes() {
            return Arrays.stream(VoucherDiscountType.values()).filter(type -> type.group() == this)
                    .map(VoucherDiscountType::getCode).toList();
        }

        public static Optional<Group> fromCode(String code) {
            return Arrays.stream(values()).filter(group -> group.code.equals(code)).findFirst();
        }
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
