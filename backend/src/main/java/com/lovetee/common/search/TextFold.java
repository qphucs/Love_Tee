package com.lovetee.common.search;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.Objects;
import java.util.regex.Pattern;

/**
 * Search in memory (lists already loaded on the server, such as the couples of one milestone): lower case, no
 * Vietnamese marks, so "nguyen" finds "Nguyễn" and "duc" finds "Đức". The same rule as the search box on the web
 * (foldText in the frontend). Database lists use KeywordSearch instead.
 */
public final class TextFold {

    private static final Pattern MARKS = Pattern.compile("\\p{M}+");

    private TextFold() {
    }

    /** Lower case without marks; "đ" becomes "d". */
    public static String fold(String text) {
        if (text == null) {
            return "";
        }
        String decomposed = Normalizer.normalize(text, Normalizer.Form.NFD);
        return MARKS.matcher(decomposed).replaceAll("").replace('đ', 'd').replace('Đ', 'd').toLowerCase(java.util.Locale.ROOT).trim();
    }

    /** true when the folded keyword is inside the folded texts (a blank keyword matches everything). */
    public static boolean matches(String keyword, String... texts) {
        String query = fold(keyword);
        if (query.isEmpty()) {
            return true;
        }
        String haystack = fold(Arrays.stream(texts).filter(Objects::nonNull).reduce("", (a, b) -> a + " " + b));
        return haystack.contains(query);
    }
}
