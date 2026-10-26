package com.lovetee.custom.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** custom_request_histories: timeline of a custom request. changedByAccountId NULL = system (expiry job). */
@Entity
@Table(name = "custom_request_histories")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CustomRequestHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "history_id")
    private Long historyId;

    @Column(name = "custom_request_id", nullable = false)
    private Long customRequestId;

    @Column(name = "status_from", length = 30)
    private String statusFrom;

    @Column(name = "status_to", nullable = false, length = 30)
    private String statusTo;

    @Column(name = "changed_by_account_id")
    private Integer changedByAccountId;

    @Column(name = "note", length = 1000)
    private String note;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = LocalDateTime.now();
        }
    }
}
