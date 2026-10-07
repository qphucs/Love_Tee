package com.lovetee.custom.entity;

import java.util.Arrays;

/** Fixed palette for text_color. When the customer does not pick one, the preview uses white or black by contrast. */
public enum CustomTextColor {
    WHITE("#FFFFFF", "Trắng"),
    BLACK("#111111", "Đen"),
    RED("#E11D48", "Đỏ"),
    PINK("#F9A8D4", "Hồng"),
    NAVY("#1E3A8A", "Xanh navy"),
    GOLD("#CA8A04", "Vàng đồng");

    private final String hex;
    private final String label;

    CustomTextColor(String hex, String label) {
        this.hex = hex;
        this.label = label;
    }

    public String getHex() {
        return hex;
    }

    public String getLabel() {
        return label;
    }

    public static boolean isAllowed(String hex) {
        return hex != null && Arrays.stream(values()).anyMatch(color -> color.hex.equalsIgnoreCase(hex));
    }

    /** Stored with the palette's own casing. */
    public static String normalize(String hex) {
        return Arrays.stream(values()).filter(color -> color.hex.equalsIgnoreCase(hex)).findFirst()
                .map(CustomTextColor::getHex).orElse(hex);
    }
}
