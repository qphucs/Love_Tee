package com.lovetee.common.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.util.List;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class ErrorResponse {
    private boolean success;
    private String message;
    private List<String> errors;
    /** Optional per-field errors (validation). Omitted from the JSON when there are none. */
    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    private List<FieldErrorResponse> fieldErrors;
    /** Set for server-side failures (DB_CONFLICT, DB_ERROR, INTERNAL_ERROR); details are only in the server log. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String errorCode;

    public static ErrorResponse error(String message, List<String> errors) {
        return new ErrorResponse(false, message, errors, null, null);
    }

    public static ErrorResponse error(String message, List<String> errors, List<FieldErrorResponse> fieldErrors) {
        return new ErrorResponse(false, message, errors, fieldErrors, null);
    }

    /** A friendly message for the client plus a code to find the full error in the log. */
    public static ErrorResponse withCode(String message, String errorCode) {
        return new ErrorResponse(false, message, List.of(message), null, errorCode);
    }
}
