package com.lovetee.custom.entity;

import java.util.Arrays;
import java.util.EnumSet;
import java.util.Optional;
import java.util.Set;

/** custom_request_items.placement and the custom types allowed at each position. */
public enum CustomPlacement {
    FRONT_CENTER("front_center", "Giữa ngực trước", EnumSet.of(CustomType.PRINT, CustomType.EMBROIDERY)),
    CHEST_LEFT("chest_left", "Ngực trái", EnumSet.of(CustomType.PRINT, CustomType.EMBROIDERY)),
    BACK_CENTER("back_center", "Giữa lưng", EnumSet.of(CustomType.PRINT));

    private final String code;
    private final String label;
    private final Set<CustomType> allowedTypes;

    CustomPlacement(String code, String label, Set<CustomType> allowedTypes) {
        this.code = code;
        this.label = label;
        this.allowedTypes = allowedTypes;
    }

    public String getCode() {
        return code;
    }

    public String getLabel() {
        return label;
    }

    public Set<CustomType> getAllowedTypes() {
        return allowedTypes;
    }

    public boolean allows(CustomType type) {
        return allowedTypes.contains(type);
    }

    public static Optional<CustomPlacement> fromCode(String code) {
        return Arrays.stream(values()).filter(placement -> placement.code.equals(code)).findFirst();
    }
}
