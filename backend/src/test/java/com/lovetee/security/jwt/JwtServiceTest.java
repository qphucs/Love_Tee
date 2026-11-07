package com.lovetee.security.jwt;

import com.lovetee.account.Account;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** A token is only accepted for the role it was issued for: tokens of manager / pos_staff die with migration 004. */
class JwtServiceTest {

    private final JwtService jwtService = new JwtService("unit-test-secret-key-at-least-32-bytes-long!!", 60_000, 120_000);

    private static Account account(String role) {
        Account account = new Account();
        account.setAccountId(4);
        account.setRole(role);
        return account;
    }

    @Test
    void tokenOfTheCurrentRoleIsAccepted() {
        String token = jwtService.generateAccessToken(4, "staff");
        assertThat(jwtService.parseAccessToken(token)).hasValueSatisfying(subject -> {
            assertThat(subject.accountId()).isEqualTo(4);
            assertThat(subject.matches(account("staff"))).isTrue();
        });
    }

    @Test
    void tokenOfAnOldRoleIsRefused() {
        // issued to manager@ before migration 004 turned the account into an admin
        String token = jwtService.generateAccessToken(4, "manager");
        assertThat(jwtService.parseAccessToken(token)).hasValueSatisfying(subject ->
                assertThat(subject.matches(account("admin"))).isFalse());
    }

    @Test
    void tokenOfAnotherRoleIsRefused() {
        String token = jwtService.generateAccessToken(4, "staff");
        assertThat(jwtService.parseAccessToken(token).orElseThrow().matches(account("admin"))).isFalse();
    }

    /** After a password change, every token issued before it is refused (access and refresh). */
    @Test
    void tokensIssuedBeforeThePasswordChangeAreRefused() {
        java.time.ZoneId vn = java.time.ZoneId.of("Asia/Ho_Chi_Minh");
        Account account = account("customer");
        JwtService.TokenSubject old = jwtService.parseAccessToken(jwtService.generateAccessToken(4, "customer")).orElseThrow();
        JwtService.TokenSubject oldRefresh = jwtService.parseRefreshToken(jwtService.generateRefreshToken(4, "customer")).orElseThrow();
        assertThat(old.validFor(account, vn)).isTrue();

        account.setPasswordChangedAt(java.time.LocalDateTime.ofInstant(old.issuedAt().plusSeconds(5), vn));
        assertThat(old.validFor(account, vn)).isFalse();
        assertThat(oldRefresh.validFor(account, vn)).isFalse();

        // a token issued after the change (the new sign-in) is accepted
        JwtService.TokenSubject fresh = new JwtService.TokenSubject(4, "customer", old.issuedAt().plusSeconds(6));
        assertThat(fresh.validFor(account, vn)).isTrue();
    }

    @Test
    void refreshTokenIsNotAnAccessToken() {
        String refresh = jwtService.generateRefreshToken(4, "staff");
        assertThat(jwtService.parseAccessToken(refresh)).isEmpty();
        assertThat(jwtService.parseRefreshToken(refresh)).isPresent();
    }
}
