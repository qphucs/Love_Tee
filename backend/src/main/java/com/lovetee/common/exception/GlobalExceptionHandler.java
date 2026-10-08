package com.lovetee.common.exception;

import com.lovetee.common.response.ErrorResponse;
import com.lovetee.common.response.FieldErrorResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.util.Collections;
import java.util.List;

@Slf4j
@ControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleResourceNotFound(ResourceNotFoundException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(ErrorResponse.error(e.getMessage(), Collections.singletonList(e.getMessage())));
    }

    @ExceptionHandler(BadRequestException.class)
    public ResponseEntity<ErrorResponse> handleBadRequest(BadRequestException e) {
        List<FieldErrorResponse> fieldErrors = e.getFieldErrors();
        List<String> errors = fieldErrors.isEmpty()
                ? Collections.singletonList(e.getMessage())
                : fieldErrors.stream().map(FieldErrorResponse::message).toList();
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(ErrorResponse.error(e.getMessage(), errors, fieldErrors));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ErrorResponse> handleIllegalArgument(IllegalArgumentException e) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(ErrorResponse.error(e.getMessage(), Collections.singletonList(e.getMessage())));
    }

    @ExceptionHandler(UnauthorizedException.class)
    public ResponseEntity<ErrorResponse> handleUnauthorized(UnauthorizedException e) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(ErrorResponse.error(e.getMessage(), Collections.singletonList(e.getMessage())));
    }

    @ExceptionHandler(ForbiddenException.class)
    public ResponseEntity<ErrorResponse> handleForbidden(ForbiddenException e) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(ErrorResponse.error(e.getMessage(), Collections.singletonList(e.getMessage())));
    }

    @ExceptionHandler(ConflictException.class)
    public ResponseEntity<ErrorResponse> handleConflict(ConflictException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(ErrorResponse.error(e.getMessage(), Collections.singletonList(e.getMessage())));
    }

    /** Unique / check constraint hit by a concurrent change (the services check first, this is the last guard). */
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ErrorResponse> handleDataIntegrity(DataIntegrityViolationException e) {
        log.error("Data integrity violation [DB_CONFLICT]", e);
        return ResponseEntity.status(HttpStatus.CONFLICT).body(ErrorResponse.withCode(
                "Dữ liệu vừa bị thay đổi hoặc bị trùng, vui lòng tải lại trang và thử lại", "DB_CONFLICT"));
    }

    /** Any other database failure: logged in full, the client gets a friendly message and a code. */
    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<ErrorResponse> handleDataAccess(DataAccessException e) {
        log.error("Database error [DB_ERROR]", e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(ErrorResponse.withCode(
                "Hệ thống chưa lưu được dữ liệu, vui lòng thử lại sau", "DB_ERROR"));
    }

    @ExceptionHandler(PayloadTooLargeException.class)
    public ResponseEntity<ErrorResponse> handlePayloadTooLarge(PayloadTooLargeException e) {
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                .body(ErrorResponse.error(e.getMessage(), Collections.singletonList(e.getMessage())));
    }

    /** Raised by Spring when a multipart file is above spring.servlet.multipart.max-file-size. */
    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ErrorResponse> handleMaxUploadSize(MaxUploadSizeExceededException e) {
        String message = "File tải lên quá lớn so với giới hạn cho phép";
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                .body(ErrorResponse.error(message, Collections.singletonList(message)));
    }

    /** Unknown path or uploaded file that does not exist. */
    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ErrorResponse> handleNoResource(NoResourceFoundException e) {
        String message = "Không tìm thấy tài nguyên";
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(ErrorResponse.error(message, Collections.singletonList(message)));
    }

    @ExceptionHandler(MissingServletRequestPartException.class)
    public ResponseEntity<ErrorResponse> handleMissingPart(MissingServletRequestPartException e) {
        String message = "Thiếu dữ liệu \"" + e.getRequestPartName() + "\" trong yêu cầu";
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(ErrorResponse.error(message, Collections.singletonList(message)));
    }

    /** Method-level security failures must stay 403 instead of falling into the generic 500 handler. */
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDenied(AccessDeniedException e) {
        String message = "Bạn không có quyền truy cập chức năng này";
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(ErrorResponse.error(message, Collections.singletonList(message)));
    }

    /** A path or query value of the wrong type (e.g. /invoices/abc) or a missing required parameter: client error. */
    @ExceptionHandler({MethodArgumentTypeMismatchException.class, MissingServletRequestParameterException.class})
    public ResponseEntity<ErrorResponse> handleBadParameter(Exception e) {
        String message = "Tham số yêu cầu không hợp lệ";
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(ErrorResponse.error(message, Collections.singletonList(message)));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleUnreadableBody(HttpMessageNotReadableException e) {
        String message = "Dữ liệu gửi lên không đúng định dạng";
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(ErrorResponse.error(message, Collections.singletonList(message)));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidationErrors(MethodArgumentNotValidException e) {
        List<FieldErrorResponse> fieldErrors = e.getBindingResult().getFieldErrors().stream()
                .map(error -> new FieldErrorResponse(error.getField(), error.getDefaultMessage()))
                .toList();
        List<String> errors = fieldErrors.stream().map(FieldErrorResponse::message).toList();
        String summary = errors.isEmpty() ? "Dữ liệu không hợp lệ" : errors.get(0);
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(ErrorResponse.error(summary, errors, fieldErrors));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleException(Exception e) {
        // Full details stay in the server log; the client never receives a stack trace or an internal message.
        log.error("Unhandled error [INTERNAL_ERROR]", e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(ErrorResponse.withCode(
                "Đã có lỗi xảy ra, vui lòng thử lại sau", "INTERNAL_ERROR"));
    }
}
