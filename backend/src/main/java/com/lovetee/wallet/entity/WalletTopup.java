package com.lovetee.wallet.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * wallet_topups: a top-up order. The customer transfers the amount to the shop's bank account with topup_code as the
 * transfer text; the payment provider (webhook) reports the money and the order is matched by that code.
 */
@Entity
@Table(name = "wallet_topups")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WalletTopup {

    public static final String PENDING = "pending";
    public static final String COMPLETED = "completed";
    public static final String EXPIRED = "expired";
    public static final String CANCELLED = "cancelled";
    public static final String MISMATCH = "mismatch";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "topup_id")
    private Integer topupId;

    /** LTNAP000001: PERSISTED computed column, read back after the insert. */
    @Generated
    @Column(name = "topup_code", insertable = false, updatable = false)
    private String topupCode;

    @Column(name = "customer_id", nullable = false)
    private Long customerId;

    @Column(name = "amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;

    @Column(name = "status", nullable = false, length = 20)
    private String status;

    /** demo | sepay */
    @Column(name = "provider", nullable = false, length = 20)
    private String provider;

    @Column(name = "provider_transaction_id", length = 100)
    private String providerTransactionId;

    @Column(name = "received_amount", precision = 15, scale = 2)
    private BigDecimal receivedAmount;

    /** The money arrived after expires_at (credited anyway, flagged for the admin). */
    @Column(name = "late_payment", nullable = false)
    @Builder.Default
    private Boolean latePayment = false;

    @Column(name = "admin_note", length = 255)
    private String adminNote;

    @Column(name = "processed_by_account_id")
    private Integer processedByAccountId;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;
}
