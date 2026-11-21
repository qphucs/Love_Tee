package com.lovetee.v2.common;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.response.FieldErrorResponse;

import java.util.List;
import java.util.Locale;

/**
 * sort of an API v2 list: "field,asc" or "field,desc" (direction asc when left out). An unknown field or direction is a
 * 400 that lists the accepted values, never silently ignored.
 */
public record SortParam(String field, boolean descending) {

    /** sort: the request value (null or blank = defaultSort); allowed: accepted fields, or "field,dir" pairs. */
    public static SortParam parse(String sort, String defaultSort, List<String> allowed) {
        String value = sort == null || sort.isBlank() ? defaultSort : sort.trim();
        String[] parts = value.split(",", -1);
        String field = parts[0].trim();
        String direction = parts.length > 1 ? parts[1].trim().toLowerCase(Locale.ROOT) : "asc";
        boolean known = parts.length <= 2 && (direction.equals("asc") || direction.equals("desc"))
                && (allowed.contains(field) || allowed.contains(field + "," + direction));
        if (!known) {
            String message = "Không sắp xếp được theo \"" + value + "\". Dùng: " + String.join(" | ", allowed);
            throw new BadRequestException(message, List.of(new FieldErrorResponse("sort", message)));
        }
        return new SortParam(field, direction.equals("desc"));
    }

    /** The "field,asc|desc" value the v1 services read. */
    public String value() {
        return field + "," + (descending ? "desc" : "asc");
    }
}
