package com.lovetee.common.exception;

/** A feature that exists in the API but is not set up on this server yet, e.g. a payment provider (HTTP 501). */
public class NotImplementedException extends RuntimeException {
    public NotImplementedException(String message) {
        super(message);
    }
}
