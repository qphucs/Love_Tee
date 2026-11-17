package com.lovetee.common.exception;

/**
 * The request is valid but conflicts with the current state (HTTP 409):
 * wrong status for the action, already invoiced, quote expired, out of stock, limit reached...
 */
public class ConflictException extends RuntimeException {
    public ConflictException(String message) {
        super(message);
    }
}
