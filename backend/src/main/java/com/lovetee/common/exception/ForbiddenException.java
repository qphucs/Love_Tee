package com.lovetee.common.exception;

/** Signed in but not allowed to perform the action (HTTP 403). */
public class ForbiddenException extends RuntimeException {
    public ForbiddenException(String message) {
        super(message);
    }
}
