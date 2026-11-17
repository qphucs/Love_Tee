package com.lovetee.common.exception;

import com.lovetee.common.response.FieldErrorResponse;

import java.util.List;

/** Invalid input (HTTP 400). May carry per-field errors such as "items[1].textContent". */
public class BadRequestException extends RuntimeException {

    private final List<FieldErrorResponse> fieldErrors;

    public BadRequestException(String message) {
        super(message);
        this.fieldErrors = List.of();
    }

    public BadRequestException(String message, List<FieldErrorResponse> fieldErrors) {
        super(message);
        this.fieldErrors = fieldErrors == null ? List.of() : List.copyOf(fieldErrors);
    }

    public List<FieldErrorResponse> getFieldErrors() {
        return fieldErrors;
    }
}
