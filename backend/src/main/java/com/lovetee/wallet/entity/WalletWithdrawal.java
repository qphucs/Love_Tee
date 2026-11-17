package com.lovetee.wallet.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * wallet_withdrawals: money sent from the wallet to a linked bank account of the customer. The wallet is debited when
 * the request is created; the admin transfers by hand from the shop's account and confirms (or rejects: refunded).
 */
@Entity
@Table(name = "wallet_withdrawals")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WalletWithdrawal {

    public static final String PENDING = "pending";
    public static final String APPROVED = "approved";
    public static final String COMPLETED = "completed";
    public static final String REJECTED = "rejected";
    public static final String CANCELLED = "cancelled";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "withdrawal_id")
    private Integer withdrawalId;

    /** LTRUT000001: PERSISTED computed column, read back after the insert. */
    @Generated
    @Column(name = "withdrawal_code", insertable = false, updatable = false)
    private String withdrawalCode;

    @Column(name = "customer_id", nullable = false)
    private Long customerId;

    @Column(name = "bank_account_id", nullable = false)
    private Integer bankAccountId;

    @Column(name = "bank_code", nullable = false, length = 20)
    private String bankCode;

    @Column(name = "bank_name", nullable = false, length = 100)
    private String bankName;

    @Column(name = "account_number", nullable = false, length = 19)
    private String accountNumber;

    @Column(name = "account_holder", nullable = false, length = 100)
    private String accountHolder;

    @Column(name = "amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;

    @Column(name = "fee", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal fee = BigDecimal.ZERO;

    @Column(name = "status", nullable = false, length = 20)
    private String status;

    @Column(name = "reject_reason", length = 255)
    private String rejectReason;

    @Column(name = "transfer_reference", length = 100)
    private String transferReference;

    @Column(name = "processed_by_account_id")
    private Integer processedByAccountId;

    @Column(name = "processed_at")
    private LocalDateTime processedAt;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
