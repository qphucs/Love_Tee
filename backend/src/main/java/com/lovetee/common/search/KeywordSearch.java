package com.lovetee.common.search;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Predicate;
import org.hibernate.query.criteria.HibernateCriteriaBuilder;

import java.util.Arrays;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * The one "keyword" search of every list: "contains" on several columns at once (OR), without case and without
 * Vietnamese marks ("nguyen" finds "Nguyễn", "duc" finds "Đức"), the LIKE wildcards typed by the user taken literally.
 * A keyword that looks like a phone number loses its spaces, dots and dashes ("0901 234" finds 0901234567).
 * <p>
 * The columns are compared with the {@value #COLLATION} collation: Vietnamese_CI_AI keeps "Đ" apart from "D", this one
 * does not (checked on SQL Server).
 */
public final class KeywordSearch {

    public static final String COLLATION = "Latin1_General_CI_AI";

    private static final Pattern PHONE_LIKE = Pattern.compile("^[\\d\\s.\\-+()]*\\d[\\d\\s.\\-+()]*$");
    private static final Pattern PHONE_SEPARATORS = Pattern.compile("[\\s.\\-()]");

    private KeywordSearch() {
    }

    /** Trimmed keyword, phone separators removed when it looks like a phone number; null when blank. */
    public static String normalize(String keyword) {
        if (keyword == null || keyword.isBlank()) {
            return null;
        }
        String trimmed = keyword.trim();
        return PHONE_LIKE.matcher(trimmed).matches() ? PHONE_SEPARATORS.matcher(trimmed).replaceAll("") : trimmed;
    }

    /** "%keyword%" for SQL Server LIKE, with [ % _ escaped; null when the keyword is blank. */
    public static String pattern(String keyword) {
        String normalized = normalize(keyword);
        if (normalized == null) {
            return null;
        }
        return "%" + normalized.replace("[", "[[]").replace("%", "[%]").replace("_", "[_]") + "%";
    }

    /** Criteria API: (col1 LIKE %kw% OR col2 LIKE %kw% ...) compared without case and marks; null when blank. */
    @SafeVarargs
    public static Predicate anyContains(CriteriaBuilder cb, String keyword, Expression<String>... columns) {
        return anyContains(cb, keyword, Arrays.asList(columns));
    }

    public static Predicate anyContains(CriteriaBuilder cb, String keyword, List<Expression<String>> columns) {
        String pattern = pattern(keyword);
        if (pattern == null) {
            return null;
        }
        HibernateCriteriaBuilder hcb = (HibernateCriteriaBuilder) cb;
        return cb.or(columns.stream()
                .map(column -> cb.like(hcb.collate(column, COLLATION), pattern))
                .toArray(Predicate[]::new));
    }

    /** Native SQL: "(a COLLATE ... LIKE :param OR b COLLATE ... LIKE :param)" for the given columns. */
    public static String sqlAnyContains(String parameter, String... columns) {
        return Arrays.stream(columns)
                .map(column -> column + " COLLATE " + COLLATION + " LIKE :" + parameter)
                .collect(Collectors.joining(" OR ", "(", ")"));
    }
}
