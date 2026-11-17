package com.lovetee.couple.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** couple_point_logs: every change of couples.shared_points. */
@Entity
@Table(name = "couple_point_logs")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CouplePointLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "log_id")
    private Integer logId;

    @Column(name = "couple_id", nullable = false)
    private Integer coupleId;

    @Column(name = "invoice_id")
    private Integer invoiceId;

    @Column(name = "points_change", nullable = false)
    private Integer pointsChange;

    @Column(name = "reason", length = 255)
    private String reason;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = LocalDateTime.now();
        }
    }
}
