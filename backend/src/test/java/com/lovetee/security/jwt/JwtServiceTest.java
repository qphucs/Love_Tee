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

    @Test
    void refreshTokenIsNotAnAccessToken() {
        String refresh = jwtService.generateRefreshToken(4, "staff");
        assertThat(jwtService.parseAccessToken(refresh)).isEmpty();
        assertThat(jwtService.parseRefreshToken(refresh)).isPresent();
    }
}
