package com.lovetee.common.response;

/** One invalid field, e.g. field = "items[1].textContent". */
public record FieldErrorResponse(String field, String message) {
}
