package com.lovetee.custom.entity;

import java.util.Arrays;
import java.util.Optional;

/** custom_request_items.custom_type. */
public enum CustomType {
    PRINT("print", "In"),
    EMBROIDERY("embroidery", "Thêu");

    private final String code;
    private final String label;

    CustomType(String code, String label) {
        this.code = code;
        this.label = label;
    }

    public String getCode() {
        return code;
    }

    public String getLabel() {
        return label;
    }

    public static Optional<CustomType> fromCode(String code) {
        return Arrays.stream(values()).filter(type -> type.code.equals(code)).findFirst();
    }
}
