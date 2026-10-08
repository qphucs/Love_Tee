package com.lovetee.security;

import java.util.Set;

/**
 * Role values stored in accounts.role (see CK_accounts_role). Exactly three roles:
 * customer: shop customer. staff: store counter (POS, invoices, stock and customers of the own store).
 * admin: the whole system.
 */
public final class Roles {

    public static final String CUSTOMER = "customer";
    public static final String STAFF = "staff";
    public static final String ADMIN = "admin";

    public static final Set<String> ALL = Set.of(CUSTOMER, STAFF, ADMIN);

    private Roles() {
    }

    /** "staff" -> "ROLE_STAFF", used as Spring Security authority. */
    public static String toAuthority(String role) {
        return "ROLE_" + role.toUpperCase();
    }

    public static boolean isValid(String role) {
        return role != null && ALL.contains(role);
    }

    public static boolean isAdmin(String role) {
        return ADMIN.equals(role);
    }

    /** May use the staff area (/staff, /api/v1/pos/**, /api/v1/staff/**). */
    public static boolean isStoreTeam(String role) {
        return STAFF.equals(role) || ADMIN.equals(role);
    }
}
