package com.lovetee.security;

import java.util.Set;

/**
 * Role values stored in accounts.role (see CK_accounts_role).
 * customer: shop customer. admin: full admin rights.
 * manager / pos_staff: may use the admin area but cannot manage staff.
 */
public final class Roles {

    public static final String CUSTOMER = "customer";
    public static final String ADMIN = "admin";
    public static final String MANAGER = "manager";
    public static final String POS_STAFF = "pos_staff";

    public static final Set<String> ADMIN_AREA_ROLES = Set.of(ADMIN, MANAGER, POS_STAFF);

    private Roles() {
    }

    /** "pos_staff" -> "ROLE_POS_STAFF", used as Spring Security authority. */
    public static String toAuthority(String role) {
        return "ROLE_" + role.toUpperCase();
    }

    public static boolean isAdminArea(String role) {
        return ADMIN_AREA_ROLES.contains(role);
    }
}
