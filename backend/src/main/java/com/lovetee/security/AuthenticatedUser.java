package com.lovetee.security;

/**
 * Principal stored in the Spring Security context after a valid JWT is read.
 * customerId: the customer profile of a customer or an admin (admins also shop); null for staff.
 */
public record AuthenticatedUser(Integer accountId, String email, String role, Long customerId) {

    public boolean isCustomer() {
        return Roles.CUSTOMER.equals(role);
    }
}
