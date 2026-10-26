package com.lovetee.security;

import org.springframework.http.HttpMethod;
import org.springframework.util.AntPathMatcher;

import java.util.List;

/**
 * Who may call which path, in order (first match wins). SecurityConfig applies exactly this list, and the API
 * documentation (x-roles of every operation) is computed from it, so the two cannot drift apart.
 */
public final class ApiAccessRules {

    /** Who passes a rule. Doc roles: public | auth | customer | staff | admin. */
    public enum Access {
        PUBLIC(List.of("public")),
        AUTHENTICATED(List.of("auth")),
        /** Shopping as a customer. The admin may use every area, so the admin passes too (staff do not). */
        CUSTOMER(List.of("customer", "admin")),
        STORE_TEAM(List.of("staff", "admin")),
        ADMIN(List.of("admin"));

        private final List<String> docRoles;

        Access(List<String> docRoles) {
            this.docRoles = docRoles;
        }

        public List<String> docRoles() {
            return docRoles;
        }
    }

    /** method null = every method. */
    public record Rule(HttpMethod method, List<String> patterns, Access access) {
    }

    public static final List<Rule> RULES = List.of(
            // Guest: authentication and catalogue browsing
            new Rule(null, List.of("/api/v1/auth/**", "/api/v2/auth/**"), Access.PUBLIC),
            new Rule(HttpMethod.GET, List.of(
                    "/api/v1/products/**",
                    "/api/v1/categories/**",
                    "/api/v1/product-bundles/**",
                    "/api/v1/milestones",
                    "/api/v1/store-info",
                    "/api/v1/address/**",
                    "/api/v1/custom-requests/options",
                    "/api/v2/products/**",
                    "/api/v2/categories/**",
                    "/api/v2/milestones",
                    "/api/v2/store-info"), Access.PUBLIC),
            new Rule(HttpMethod.GET, List.of("/api/v1/banks"), Access.PUBLIC),
            // Payment provider webhooks: no login, every call is verified by the provider's gateway (401 otherwise)
            new Rule(HttpMethod.POST, List.of("/api/v1/payments/webhook/*"), Access.PUBLIC),
            // Uploaded images and previews: random UUID names; uploading itself requires login
            new Rule(HttpMethod.GET, List.of("/uploads/**"), Access.PUBLIC),

            // Admin area: the whole system, admin only (the API documentation /api/v1/admin/api-docs included)
            new Rule(null, List.of("/api/v1/admin/**", "/api/v2/admin/**"), Access.ADMIN),
            // Counter and back office of the one shop: POS, invoices, stock and customers. Staff limits (no refund, no
            // disposal, customers: name and phone only) are checked in the services.
            new Rule(null, List.of("/api/v1/pos/**", "/api/v1/staff/**", "/api/v2/pos/**", "/api/v2/staff/**"), Access.STORE_TEAM),

            // Any signed-in account: own account information and notifications
            new Rule(null, List.of("/api/v1/me", "/api/v1/me/profile", "/api/v1/me/password", "/api/v1/me/notifications/**",
                    "/api/v2/me", "/api/v2/me/profile", "/api/v2/me/password", "/api/v2/me/notifications/**"), Access.AUTHENTICATED),
            // Custom request detail / timeline: owner customer or admin (checked in the service)
            new Rule(HttpMethod.GET, List.of("/api/v1/custom-requests/*", "/api/v1/custom-requests/*/histories"), Access.AUTHENTICATED),

            // Customer (and admin, who also shops as a customer): shopping, orders, vouchers, couple features
            new Rule(null, List.of(
                    "/api/v1/cart/**",
                    "/api/v1/checkout/**",
                    "/api/v1/invoices/**",
                    "/api/v1/me/**",
                    "/api/v1/vouchers/**",
                    "/api/v1/couples/**",
                    "/api/v1/couple-milestone-rewards/**",
                    "/api/v1/custom-requests/**",
                    "/api/v1/payment-transactions/**",
                    "/api/v2/cart/**",
                    "/api/v2/checkout/**",
                    "/api/v2/me/**",
                    "/api/v2/vouchers/**",
                    "/api/v2/couples/**",
                    "/api/v2/couple-rewards/**"), Access.CUSTOMER));

    /** Paths no rule names: any signed-in account (SecurityConfig ends with anyRequest().authenticated()). */
    public static final Access OTHERWISE = Access.AUTHENTICATED;

    private static final AntPathMatcher MATCHER = new AntPathMatcher();

    private ApiAccessRules() {
    }

    /** Access of a documented path such as /api/v2/products/{productId} (path variables count as one segment). */
    public static Access accessOf(String method, String path) {
        String probe = path.replaceAll("\\{[^/}]+}", "x");
        for (Rule rule : RULES) {
            if ((rule.method() == null || rule.method().name().equalsIgnoreCase(method))
                    && rule.patterns().stream().anyMatch(pattern -> MATCHER.match(pattern, probe))) {
                return rule.access();
            }
        }
        return OTHERWISE;
    }
}
