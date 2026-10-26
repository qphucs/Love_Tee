package com.lovetee.voucher.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@Entity
@Table(name = "customer_vouchers")
@Getter
@Setter
public class CustomerVoucher {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "customer_voucher_id")
    private Integer customerVoucherId;

    @Column(name = "customer_id")
    private Integer customerId;

    @Column(name = "couple_id")
    private Integer coupleId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "voucher_id")
    private Voucher voucher;

    @Column(name = "milestone_id")
    private Integer milestoneId;

    @Column(name = "status")
    private String status; // available, used, expired, cancelled

    @Column(name = "assigned_at")
    private LocalDateTime assignedAt;

    @Column(name = "expires_at")
    private LocalDateTime expiresAt;

    @Column(name = "used_at")
    private LocalDateTime usedAt;

    /**
     * Record created when a public code was used without having been issued: assigned and used at the same moment.
     * Such a record is cancelled (not made available again) when its invoice is cancelled.
     */
    public boolean isCreatedAtUse() {
        return milestoneId == null && assignedAt != null && assignedAt.equals(usedAt);
    }

    /** milestone, public (created when a public code was used) or admin (issued by the shop). */
    public String source() {
        if (milestoneId != null) {
            return "milestone";
        }
        return isCreatedAtUse() ? "public" : "admin";
    }
}
