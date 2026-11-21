package com.lovetee.common.response;

import jakarta.servlet.http.HttpServletRequest;

/**
 * API versions. v1 answers { success, message, data } and errors as ErrorResponse; v2 answers the resource itself with
 * the HTTP status (201, 204...) and errors as Problem Details (ApiProblem). Both run on the same services.
 */
public final class ApiVersion {

    public static final String V1 = "/api/v1";
    public static final String V2 = "/api/v2";

    private ApiVersion() {
    }

    /** True for a request under /api/v2 (errors are then written as application/problem+json). */
    public static boolean isV2(HttpServletRequest request) {
        if (request == null) {
            return false;
        }
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return path.equals(V2) || path.startsWith(V2 + "/");
    }
}
