package com.lovetee.common.util;

import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.common.exception.UnauthorizedException;
import com.lovetee.security.AuthenticatedUser;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/** Reads the signed-in account placed in the security context by JwtAuthenticationFilter. */
@Component
public class SecurityUtils {

    public AuthenticatedUser getCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof AuthenticatedUser user) {
            return user;
        }
        throw new UnauthorizedException("Vui lòng đăng nhập để tiếp tục");
    }

    public Integer getCurrentAccountId() {
        return getCurrentUser().accountId();
    }

    /** Customer profile id of the signed-in customer; staff/admin accounts have none. */
    public Long getCurrentCustomerId() {
        AuthenticatedUser user = getCurrentUser();
        if (user.customerId() == null) {
            throw new ForbiddenException("Chức năng này chỉ dành cho tài khoản khách hàng");
        }
        return user.customerId();
    }
}
