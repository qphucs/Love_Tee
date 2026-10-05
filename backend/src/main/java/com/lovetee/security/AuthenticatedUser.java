package com.lovetee.security;

/**
 * Principal stored in the Spring Security context after a valid JWT is read.
 * customerId is null for staff/admin accounts that have no customer profile.
 */
public record AuthenticatedUser(Integer accountId, String email, String role, Long customerId) {

    public boolean isCustomer() {
        return Roles.CUSTOMER.equals(role);
    }
}
