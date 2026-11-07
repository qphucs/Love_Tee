package com.lovetee.auth.session;

import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.UnauthorizedException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.UUID;

@Service
public class AuthSessionService {
    private final AuthSessionRepository repository;
    private final Clock clock;
    private final int idleTimeoutSeconds;
    private final int absoluteTimeoutSeconds;

    public AuthSessionService(AuthSessionRepository repository, Clock clock,
            @Value("${app.auth.idle-timeout-seconds:1800}") int idleTimeoutSeconds,
            @Value("${app.auth.absolute-timeout-seconds:604800}") int absoluteTimeoutSeconds) {
        this.repository = repository;
        this.clock = clock;
        this.idleTimeoutSeconds = idleTimeoutSeconds;
        this.absoluteTimeoutSeconds = absoluteTimeoutSeconds;
    }

    @Transactional
    public String open(Integer accountId, String browserKey, String provider) {
        if (browserKey == null || browserKey.isBlank()) throw new UnauthorizedException("Thiếu định danh trình duyệt. Hãy tải lại trang.");
        String browserHash = hash(browserKey);
        LocalDateTime now = LocalDateTime.now(clock);
        repository.findFirstByBrowserKeyHashAndRevokedAtIsNull(browserHash).ifPresent(existing -> {
            if (existing.getIdleExpiresAt().isAfter(now) && existing.getAbsoluteExpiresAt().isAfter(now)
                    && !existing.getAccountId().equals(accountId)) {
                throw new ConflictException("Trình duyệt này đang đăng nhập tài khoản khác. Hãy đăng xuất trước.");
            }
            existing.setRevokedAt(now);
            repository.save(existing);
        });
        String sessionId = UUID.randomUUID().toString();
        AuthSession session = new AuthSession();
        session.setAccountId(accountId);
        session.setSessionTokenHash(hash(sessionId));
        session.setBrowserKeyHash(browserHash);
        session.setAuthProvider(provider == null ? "email" : provider);
        session.setCreatedAt(now);
        session.setLastActivityAt(now);
        session.setIdleExpiresAt(now.plusSeconds(idleTimeoutSeconds));
        session.setAbsoluteExpiresAt(now.plusSeconds(absoluteTimeoutSeconds));
        repository.saveAndFlush(session);
        return sessionId;
    }

    @Transactional
    public boolean touch(String sessionId, Integer accountId, String browserKey) {
        if (sessionId == null || browserKey == null) return false;
        AuthSession session = repository.findBySessionTokenHashAndRevokedAtIsNull(hash(sessionId)).orElse(null);
        LocalDateTime now = LocalDateTime.now(clock);
        if (session == null || !session.getAccountId().equals(accountId)
                || !constantTimeEquals(session.getBrowserKeyHash(), hash(browserKey))
                || !session.getIdleExpiresAt().isAfter(now)
                || !session.getAbsoluteExpiresAt().isAfter(now)) {
            if (session != null) { session.setRevokedAt(now); repository.save(session); }
            return false;
        }
        session.setLastActivityAt(now);
        session.setIdleExpiresAt(now.plusSeconds(idleTimeoutSeconds).isBefore(session.getAbsoluteExpiresAt())
                ? now.plusSeconds(idleTimeoutSeconds) : session.getAbsoluteExpiresAt());
        repository.save(session);
        return true;
    }

    @Transactional
    public void revokeBrowser(String browserKey) {
        if (browserKey == null || browserKey.isBlank()) return;
        repository.findFirstByBrowserKeyHashAndRevokedAtIsNull(hash(browserKey)).ifPresent(session -> {
            session.setRevokedAt(LocalDateTime.now(clock));
            repository.save(session);
        });
    }

    public static String hash(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }
}
