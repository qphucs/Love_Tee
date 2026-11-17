package com.lovetee.v2.common;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.response.FieldErrorResponse;

import java.util.List;

/** Filters of API v2 with a fixed set of values: an unknown value is a 400 on that parameter, never ignored. */
public final class V2Params {

    private V2Params() {
    }

    /** The value (null when empty) after checking it is one of allowed. */
    public static String oneOf(String name, String value, List<String> allowed) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        if (!allowed.contains(trimmed)) {
            String message = "Giá trị của \"" + name + "\" không hợp lệ. Dùng: " + String.join(" | ", allowed);
            throw new BadRequestException(message, List.of(new FieldErrorResponse(name, message)));
        }
        return trimmed;
    }

    /** sort=field,dir checked against the fields; null when absent (the service keeps its default order). */
    public static String sort(String sort, List<String> fields) {
        return sort == null || sort.isBlank() ? null : SortParam.parse(sort, null, fields).value();
    }
}
