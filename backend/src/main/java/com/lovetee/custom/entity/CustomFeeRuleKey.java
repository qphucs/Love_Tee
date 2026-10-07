package com.lovetee.custom.entity;

import java.util.Arrays;
import java.util.Optional;

/** custom_fee_rules.rule_key (CK_custom_fee_rules_key). */
public enum CustomFeeRuleKey {
    PRINT_TEXT("print_text"),
    PRINT_IMAGE("print_image"),
    PRINT_TEXT_IMAGE("print_text_image"),
    EMBROIDERY_TEXT("embroidery_text"),
    SURCHARGE_BACK_CENTER("surcharge_back_center");

    private final String code;

    CustomFeeRuleKey(String code) {
        this.code = code;
    }

    public String getCode() {
        return code;
    }

    public static Optional<CustomFeeRuleKey> fromCode(String code) {
        return Arrays.stream(values()).filter(key -> key.code.equals(code)).findFirst();
    }
}
