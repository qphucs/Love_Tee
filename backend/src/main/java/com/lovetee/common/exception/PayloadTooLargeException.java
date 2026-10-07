package com.lovetee.common.exception;

/** An uploaded file is larger than allowed (HTTP 413). */
public class PayloadTooLargeException extends RuntimeException {
    public PayloadTooLargeException(String message) {
        super(message);
    }
}
