package com.lovetee.common.util;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

@Component
public class SecurityUtils {

    public Long getCurrentCustomerId(HttpServletRequest request) {
        if (request != null) {
            String customerIdHeader = request.getHeader("X-Customer-Id");
            if (customerIdHeader != null && !customerIdHeader.trim().isEmpty()) {
                try {
                    return Long.parseLong(customerIdHeader.trim());
                } catch (NumberFormatException ignored) {
                }
            }
        }

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.isAuthenticated() && !"anonymousUser".equals(authentication.getPrincipal())) {
            Object principal = authentication.getPrincipal();
            if (principal instanceof Number) {
                return ((Number) principal).longValue();
            }
        }

        // Default fallback to customer ID 1 for testing / development
        return 1L;
    }
}
