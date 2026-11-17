package com.lovetee.common.util;

import java.text.Normalizer;
import java.util.Locale;

/** Builds URL slugs from Vietnamese names: "Áo Thun Đôi" -> "ao-thun-doi". */
public final class SlugUtils {

    private SlugUtils() {
    }

    public static String toSlug(String text) {
        if (text == null) {
            return "";
        }
        String withoutAccents = Normalizer.normalize(text.trim(), Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .replace('đ', 'd')
                .replace('Đ', 'D');
        return withoutAccents.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("(^-+|-+$)", "");
    }
}
