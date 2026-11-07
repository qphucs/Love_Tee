package com.lovetee.auth.session;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface AuthSessionRepository extends JpaRepository<AuthSession, Long> {
    Optional<AuthSession> findBySessionTokenHashAndRevokedAtIsNull(String hash);
    Optional<AuthSession> findFirstByBrowserKeyHashAndRevokedAtIsNull(String hash);
}
