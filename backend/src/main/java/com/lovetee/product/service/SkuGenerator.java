package com.lovetee.product.service;

import com.lovetee.common.util.SlugUtils;

import java.util.Locale;
import java.util.function.Predicate;

/**
 * SKU of a variant: {product code}-{MÀU}-{SIZE} without accents, upper case, e.g. SP000012-HONG-PASTEL-M.
 * Gendered variants of a couple product share colors and sizes, so they end with -NAM / -NU
 * (SP000012-TRANG-M-NAM, SP000012-TRANG-M-NU); unisex ones have no suffix. At most 50 characters (the color part is
 * shortened), and -2, -3... is added in the rare case two colors give the same text.
 */
public final class SkuGenerator {

    static final int MAX_LENGTH = 50;

    private SkuGenerator() {
    }

    public static String skuOf(String productCode, String color, String size, String gender, Predicate<String> taken) {
        String sizePart = upper(size);
        String genderPart = switch (gender == null ? "" : gender) {
            case "male" -> "-NAM";
            case "female" -> "-NU";
            default -> "";
        };
        String fixed = productCode + "-" + "-" + sizePart + genderPart;
        String colorPart = upper(color);
        int room = MAX_LENGTH - fixed.length() - 3; // keep 3 characters for a "-NN" suffix
        if (colorPart.length() > room) {
            colorPart = colorPart.substring(0, Math.max(room, 1)).replaceAll("-+$", "");
        }
        String base = productCode + "-" + colorPart + "-" + sizePart + genderPart;
        String candidate = base;
        int suffix = 2;
        while (taken.test(candidate)) {
            candidate = base + "-" + suffix++;
        }
        return candidate;
    }

    private static String upper(String text) {
        String slug = SlugUtils.toSlug(text).toUpperCase(Locale.ROOT);
        return slug.isEmpty() ? "X" : slug;
    }
}
