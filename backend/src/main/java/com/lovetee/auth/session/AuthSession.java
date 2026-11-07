package com.lovetee.auth.session;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@Entity
@Table(name = "auth_sessions")
@Getter @Setter
public class AuthSession {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "session_id") private Long id;
    @Column(name = "account_id", nullable = false) private Integer accountId;
    @Column(name = "session_token_hash", nullable = false, unique = true, length = 64) private String sessionTokenHash;
    @Column(name = "browser_key_hash", nullable = false, length = 64) private String browserKeyHash;
    @Column(name = "auth_provider", nullable = false, length = 20) private String authProvider = "email";
    @Column(name = "created_at", nullable = false) private LocalDateTime createdAt;
    @Column(name = "last_activity_at", nullable = false) private LocalDateTime lastActivityAt;
    @Column(name = "idle_expires_at", nullable = false) private LocalDateTime idleExpiresAt;
    @Column(name = "absolute_expires_at", nullable = false) private LocalDateTime absoluteExpiresAt;
    @Column(name = "revoked_at") private LocalDateTime revokedAt;
}
