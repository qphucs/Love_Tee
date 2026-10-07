package com.lovetee.custom.entity;

import java.util.Arrays;
import java.util.Optional;

/** Fonts offered for printed/embroidered text; all loaded from Google Fonts with the Vietnamese subset. */
public enum CustomFont {
    BE_VIETNAM_PRO("be_vietnam_pro", "Be Vietnam Pro", "'Be Vietnam Pro', sans-serif", "Be+Vietnam+Pro:wght@600"),
    DANCING_SCRIPT("dancing_script", "Dancing Script", "'Dancing Script', cursive", "Dancing+Script:wght@600"),
    PACIFICO("pacifico", "Pacifico", "'Pacifico', cursive", "Pacifico"),
    PLAYFAIR_DISPLAY("playfair_display", "Playfair Display", "'Playfair Display', serif", "Playfair+Display:wght@600"),
    LOBSTER("lobster", "Lobster", "'Lobster', cursive", "Lobster");

    private final String key;
    private final String label;
    private final String cssFamily;
    private final String googleFamilyParam;

    CustomFont(String key, String label, String cssFamily, String googleFamilyParam) {
        this.key = key;
        this.label = label;
        this.cssFamily = cssFamily;
        this.googleFamilyParam = googleFamilyParam;
    }

    public String getKey() {
        return key;
    }

    public String getLabel() {
        return label;
    }

    public String getCssFamily() {
        return cssFamily;
    }

    public String getGoogleFontUrl() {
        return "https://fonts.googleapis.com/css2?family=" + googleFamilyParam + "&subset=vietnamese&display=swap";
    }

    public static Optional<CustomFont> fromKey(String key) {
        return Arrays.stream(values()).filter(font -> font.key.equals(key)).findFirst();
    }
}
