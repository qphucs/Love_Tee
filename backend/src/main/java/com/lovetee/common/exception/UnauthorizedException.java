package com.lovetee.common.exception;

/** Not signed in, wrong credentials or invalid token (HTTP 401). */
public class UnauthorizedException extends RuntimeException {
    public UnauthorizedException(String message) {
        super(message);
    }
}
