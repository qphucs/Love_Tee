package com.lovetee.common.exception;

import com.lovetee.common.response.ApiProblem;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.response.ErrorResponse;
import com.lovetee.common.response.FieldErrorResponse;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.util.Collections;
import java.util.List;

/**
 * One mapping from exceptions to HTTP status and Vietnamese message for both API versions. Under /api/v1 the body is
 * ErrorResponse (unchanged); under /api/v2 it is ApiProblem (application/problem+json) with a stable code.
 */
@Slf4j
@ControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<Object> handleResourceNotFound(ResourceNotFoundException e, HttpServletRequest request) {
        return simple(request, HttpStatus.NOT_FOUND, "NOT_FOUND", e.getMessage());
    }

    @ExceptionHandler(BadRequestException.class)
    public ResponseEntity<Object> handleBadRequest(BadRequestException e, HttpServletRequest request) {
        List<FieldErrorResponse> fieldErrors = e.getFieldErrors();
        List<String> errors = fieldErrors.isEmpty()
                ? Collections.singletonList(e.getMessage())
                : fieldErrors.stream().map(FieldErrorResponse::message).toList();
        return respond(request, HttpStatus.BAD_REQUEST, fieldErrors.isEmpty() ? "BAD_REQUEST" : "VALIDATION_FAILED",
                e.getMessage(), fieldErrors, ErrorResponse.error(e.getMessage(), errors, fieldErrors));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Object> handleIllegalArgument(IllegalArgumentException e, HttpServletRequest request) {
        return simple(request, HttpStatus.BAD_REQUEST, "BAD_REQUEST", e.getMessage());
    }

    @ExceptionHandler(UnauthorizedException.class)
    public ResponseEntity<Object> handleUnauthorized(UnauthorizedException e, HttpServletRequest request) {
        return simple(request, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", e.getMessage());
    }

    @ExceptionHandler(ForbiddenException.class)
    public ResponseEntity<Object> handleForbidden(ForbiddenException e, HttpServletRequest request) {
        return simple(request, HttpStatus.FORBIDDEN, "FORBIDDEN", e.getMessage());
    }

    @ExceptionHandler(ConflictException.class)
    public ResponseEntity<Object> handleConflict(ConflictException e, HttpServletRequest request) {
        return simple(request, HttpStatus.CONFLICT, "CONFLICT", e.getMessage());
    }

    @ExceptionHandler(TooManyRequestsException.class)
    public ResponseEntity<Object> handleTooManyRequests(TooManyRequestsException e, HttpServletRequest request) {
        return simple(request, HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_REQUESTS", e.getMessage());
    }

    @ExceptionHandler(NotImplementedException.class)
    public ResponseEntity<Object> handleNotImplemented(NotImplementedException e, HttpServletRequest request) {
        return simple(request, HttpStatus.NOT_IMPLEMENTED, "NOT_IMPLEMENTED", e.getMessage());
    }

    /** Unique / check constraint hit by a concurrent change (the services check first, this is the last guard). */
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Object> handleDataIntegrity(DataIntegrityViolationException e, HttpServletRequest request) {
        log.error("Data integrity violation [DB_CONFLICT]", e);
        return withCode(request, HttpStatus.CONFLICT, "DB_CONFLICT",
                "Dữ liệu vừa bị thay đổi hoặc bị trùng, vui lòng tải lại trang và thử lại");
    }

    /** Any other database failure: logged in full, the client gets a friendly message and a code. */
    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<Object> handleDataAccess(DataAccessException e, HttpServletRequest request) {
        log.error("Database error [DB_ERROR]", e);
        return withCode(request, HttpStatus.INTERNAL_SERVER_ERROR, "DB_ERROR",
                "Hệ thống chưa lưu được dữ liệu, vui lòng thử lại sau");
    }

    @ExceptionHandler(PayloadTooLargeException.class)
    public ResponseEntity<Object> handlePayloadTooLarge(PayloadTooLargeException e, HttpServletRequest request) {
        return simple(request, HttpStatus.PAYLOAD_TOO_LARGE, "PAYLOAD_TOO_LARGE", e.getMessage());
    }

    /** Raised by Spring when a multipart file is above spring.servlet.multipart.max-file-size. */
    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<Object> handleMaxUploadSize(MaxUploadSizeExceededException e, HttpServletRequest request) {
        return simple(request, HttpStatus.PAYLOAD_TOO_LARGE, "PAYLOAD_TOO_LARGE", "File tải lên quá lớn so với giới hạn cho phép");
    }

    /** Unknown path or uploaded file that does not exist (404 whichever of the two Spring raises). */
    @ExceptionHandler({NoResourceFoundException.class, NoHandlerFoundException.class})
    public ResponseEntity<Object> handleNoResource(Exception e, HttpServletRequest request) {
        return simple(request, HttpStatus.NOT_FOUND, "NOT_FOUND", "Không tìm thấy tài nguyên");
    }

    @ExceptionHandler(MissingServletRequestPartException.class)
    public ResponseEntity<Object> handleMissingPart(MissingServletRequestPartException e, HttpServletRequest request) {
        String message = "Thiếu dữ liệu \"" + e.getRequestPartName() + "\" trong yêu cầu";
        return respond(request, HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", message,
                List.of(new FieldErrorResponse(e.getRequestPartName(), message)),
                ErrorResponse.error(message, Collections.singletonList(message)));
    }

    /** Method-level security failures must stay 403 instead of falling into the generic 500 handler. */
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Object> handleAccessDenied(AccessDeniedException e, HttpServletRequest request) {
        return simple(request, HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền truy cập chức năng này");
    }

    /** A path or query value of the wrong type (e.g. /invoices/abc) or a missing required parameter: client error. */
    @ExceptionHandler({MethodArgumentTypeMismatchException.class, MissingServletRequestParameterException.class})
    public ResponseEntity<Object> handleBadParameter(Exception e, HttpServletRequest request) {
        String message = "Tham số yêu cầu không hợp lệ";
        String name = e instanceof MethodArgumentTypeMismatchException mismatch ? mismatch.getName()
                : ((MissingServletRequestParameterException) e).getParameterName();
        String detail = e instanceof MissingServletRequestParameterException
                ? "Thiếu tham số \"" + name + "\"" : "Giá trị của \"" + name + "\" không hợp lệ";
        return respond(request, HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", detail,
                List.of(new FieldErrorResponse(name, detail)), ErrorResponse.error(message, Collections.singletonList(message)));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Object> handleUnreadableBody(HttpMessageNotReadableException e, HttpServletRequest request) {
        return simple(request, HttpStatus.BAD_REQUEST, "BAD_REQUEST", "Dữ liệu gửi lên không đúng định dạng");
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Object> handleValidationErrors(MethodArgumentNotValidException e, HttpServletRequest request) {
        List<FieldErrorResponse> fieldErrors = e.getBindingResult().getFieldErrors().stream()
                .map(error -> new FieldErrorResponse(error.getField(), error.getDefaultMessage()))
                .toList();
        List<String> errors = fieldErrors.stream().map(FieldErrorResponse::message).toList();
        String summary = errors.isEmpty() ? "Dữ liệu không hợp lệ" : errors.get(0);
        return respond(request, HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", summary, fieldErrors,
                ErrorResponse.error(summary, errors, fieldErrors));
    }

    /** Wrong HTTP method on an existing path: 405 in v2 (v1 keeps its old answer, the generic error). */
    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<Object> handleMethodNotAllowed(HttpRequestMethodNotSupportedException e, HttpServletRequest request) {
        if (!ApiVersion.isV2(request)) {
            return handleException(e, request);
        }
        String allowed = e.getSupportedHttpMethods() == null ? "" : " Dùng: " + String.join(", ",
                e.getSupportedHttpMethods().stream().map(Object::toString).toList());
        return simple(request, HttpStatus.METHOD_NOT_ALLOWED, "METHOD_NOT_ALLOWED",
                "Đường dẫn này không hỗ trợ phương thức " + e.getMethod() + "." + allowed);
    }

    /** Body sent with another Content-Type than the endpoint reads: 415 in v2 (v1 keeps the generic error). */
    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<Object> handleMediaType(HttpMediaTypeNotSupportedException e, HttpServletRequest request) {
        if (!ApiVersion.isV2(request)) {
            return handleException(e, request);
        }
        return simple(request, HttpStatus.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_MEDIA_TYPE",
                "Định dạng dữ liệu gửi lên không được hỗ trợ");
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Object> handleException(Exception e, HttpServletRequest request) {
        // Full details stay in the server log; the client never receives a stack trace or an internal message.
        log.error("Unhandled error [INTERNAL_ERROR]", e);
        return withCode(request, HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "Đã có lỗi xảy ra, vui lòng thử lại sau");
    }

    // ------------------------------------------------------------------ body of each version

    private static ResponseEntity<Object> simple(HttpServletRequest request, HttpStatus status, String code, String message) {
        return respond(request, status, code, message, List.of(),
                ErrorResponse.error(message, Collections.singletonList(message)));
    }

    private static ResponseEntity<Object> withCode(HttpServletRequest request, HttpStatus status, String code, String message) {
        return respond(request, status, code, message, List.of(), ErrorResponse.withCode(message, code));
    }

    private static ResponseEntity<Object> respond(HttpServletRequest request, HttpStatus status, String code, String message,
                                                  List<FieldErrorResponse> fieldErrors, ErrorResponse v1Body) {
        if (ApiVersion.isV2(request)) {
            return ResponseEntity.status(status).contentType(MediaType.APPLICATION_PROBLEM_JSON)
                    .body(ApiProblem.of(status, code, message, request.getRequestURI(), fieldErrors));
        }
        return ResponseEntity.status(status).body(v1Body);
    }
}
