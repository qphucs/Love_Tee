package com.lovetee.common.exception;

/** A per-account limit was reached (HTTP 429): too many lookups of ID LoveTee, too many ID changes today... */
public class TooManyRequestsException extends RuntimeException {
    public TooManyRequestsException(String message) {
        super(message);
    }
}
