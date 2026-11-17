package com.lovetee.checkout.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** invoice_histories: one row per invoice status change (status_from NULL = invoice created). */
@Entity
@Table(name = "invoice_histories")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InvoiceHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "history_id")
    private Long historyId;

    @Column(name = "invoice_id", nullable = false)
    private Long invoiceId;

    @Column(name = "status_from", length = 30)
    private String statusFrom;

    @Column(name = "status_to", nullable = false, length = 30)
    private String statusTo;

    /** NULL = done by the system. */
    @Column(name = "updated_by_account_id")
    private Integer updatedByAccountId;

    @Column(name = "note", columnDefinition = "NVARCHAR(MAX)")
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
