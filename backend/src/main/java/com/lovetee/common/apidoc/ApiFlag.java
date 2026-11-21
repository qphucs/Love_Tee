package com.lovetee.common.apidoc;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks an endpoint in the API documentation (extension x-flag): "stub" = placeholder that does nothing yet,
 * "legacy" = kept for compatibility, use the newer one.
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface ApiFlag {
    String value();
}
