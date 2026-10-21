package com.lovetee.security.jwt;

import com.lovetee.account.Account;
import com.lovetee.security.Roles;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Date;
import java.util.Optional;

@Service
public class JwtService {

    private static final String CLAIM_ROLE = "role";
    private static final String CLAIM_TOKEN_TYPE = "type";
    private static final String TYPE_ACCESS = "access";
    private static final String TYPE_REFRESH = "refresh";

    private final SecretKey signingKey;
    private final long accessTokenExpirationMs;
    private final long refreshTokenExpirationMs;

    public JwtService(
            @Value("${app.jwt.secret}") String secret,
            @Value("${app.jwt.expiration-ms}") long accessTokenExpirationMs,
            @Value("${app.jwt.refresh-expiration-ms}") long refreshTokenExpirationMs) {
        byte[] keyBytes = secret.getBytes(StandardCharsets.UTF_8);
        if (keyBytes.length < 32) {
            throw new IllegalStateException("app.jwt.secret must be at least 32 bytes for HS256");
        }
        this.signingKey = Keys.hmacShaKeyFor(keyBytes);
        this.accessTokenExpirationMs = accessTokenExpirationMs;
        this.refreshTokenExpirationMs = refreshTokenExpirationMs;
    }

    public String generateAccessToken(Integer accountId, String role) {
        return buildToken(accountId, role, TYPE_ACCESS, accessTokenExpirationMs);
    }

    public String generateRefreshToken(Integer accountId, String role) {
        return buildToken(accountId, role, TYPE_REFRESH, refreshTokenExpirationMs);
    }

    public long getAccessTokenExpirationMs() {
        return accessTokenExpirationMs;
    }

    /** Account id and role of the token, read from a valid, unexpired token of the expected type. */
    public record TokenSubject(Integer accountId, String role, Instant issuedAt) {

        public TokenSubject(Integer accountId, String role) {
            this(accountId, role, null);
        }

        /**
         * The token was issued for the account's current role. A token issued before the role changed (for example
         * manager / pos_staff before migration 004, or a staff member promoted to admin) is refused: sign in again.
         */
        public boolean matches(Account account) {
            return Roles.isValid(role) && role.equals(account.getRole());
        }

        /**
         * matches(account), and the token was not issued before the last password change (accounts.password_changed_at,
         * shop time to the second; iat is to the second too, so a token of that same second is still accepted).
         */
        public boolean validFor(Account account, ZoneId shopZone) {
            if (!matches(account)) {
                return false;
            }
            if (account.getPasswordChangedAt() == null || issuedAt == null) {
                return account.getPasswordChangedAt() == null;
            }
            return !issuedAt.isBefore(account.getPasswordChangedAt().atZone(shopZone).toInstant());
        }
    }

    public Optional<TokenSubject> parseAccessToken(String token) {
        return parseToken(token, TYPE_ACCESS);
    }

    public Optional<TokenSubject> parseRefreshToken(String token) {
        return parseToken(token, TYPE_REFRESH);
    }

    private String buildToken(Integer accountId, String role, String tokenType, long expirationMs) {
        Date now = new Date();
        return Jwts.builder()
                .setSubject(String.valueOf(accountId))
                .claim(CLAIM_ROLE, role)
                .claim(CLAIM_TOKEN_TYPE, tokenType)
                .setIssuedAt(now)
                .setExpiration(new Date(now.getTime() + expirationMs))
                .signWith(signingKey, SignatureAlgorithm.HS256)
                .compact();
    }

    private Optional<TokenSubject> parseToken(String token, String expectedType) {
        try {
            Claims claims = Jwts.parserBuilder()
                    .setSigningKey(signingKey)
                    .build()
                    .parseClaimsJws(token)
                    .getBody();
            if (!expectedType.equals(claims.get(CLAIM_TOKEN_TYPE, String.class))) {
                return Optional.empty();
            }
            Date issuedAt = claims.getIssuedAt();
            return Optional.of(new TokenSubject(Integer.valueOf(claims.getSubject()), claims.get(CLAIM_ROLE, String.class),
                    issuedAt == null ? null : issuedAt.toInstant()));
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
