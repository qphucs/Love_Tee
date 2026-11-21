package com.lovetee.common.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import org.springframework.http.HttpStatus;

import java.util.List;
import java.util.Locale;

/**
 * Error body of API v2, Problem Details (RFC 9457) sent as application/problem+json:
 * type = urn:lovetee:problem:{code}, title = generic text of the status, status, detail = what went wrong (Vietnamese,
 * shown to the user), instance = request path, code = stable machine code, errors = invalid fields (validation only).
 */
@JsonInclude(JsonInclude.Include.NON_EMPTY)
public record ApiProblem(String type, String title, int status, String detail, String instance, String code,
                         List<FieldErrorResponse> errors) {

    public static ApiProblem of(HttpStatus status, String code, String detail, String instance,
                                List<FieldErrorResponse> errors) {
        return new ApiProblem("urn:lovetee:problem:" + code.toLowerCase(Locale.ROOT).replace('_', '-'),
                titleOf(status), status.value(), detail, instance, code, errors == null ? List.of() : errors);
    }

    static String titleOf(HttpStatus status) {
        return switch (status) {
            case BAD_REQUEST -> "Yêu cầu không hợp lệ";
            case UNAUTHORIZED -> "Chưa đăng nhập";
            case FORBIDDEN -> "Không có quyền";
            case NOT_FOUND -> "Không tìm thấy";
            case METHOD_NOT_ALLOWED -> "Phương thức không được hỗ trợ";
            case CONFLICT -> "Xung đột dữ liệu";
            case PAYLOAD_TOO_LARGE -> "Dữ liệu quá lớn";
            case UNSUPPORTED_MEDIA_TYPE -> "Định dạng dữ liệu không được hỗ trợ";
            default -> status.is5xxServerError() ? "Lỗi hệ thống" : status.getReasonPhrase();
        };
    }
}
