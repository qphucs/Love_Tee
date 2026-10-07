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

    public static ErrorResponse error(String message, List<String> errors) {
        return new ErrorResponse(false, message, errors, null);
    }

    public static ErrorResponse error(String message, List<String> errors, List<FieldErrorResponse> fieldErrors) {
        return new ErrorResponse(false, message, errors, fieldErrors);
    }
}
