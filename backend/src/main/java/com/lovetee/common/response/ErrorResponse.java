package com.lovetee.common.response;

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

    public static ErrorResponse error(String message, List<String> errors) {
        return new ErrorResponse(false, message, errors);
    }
}
