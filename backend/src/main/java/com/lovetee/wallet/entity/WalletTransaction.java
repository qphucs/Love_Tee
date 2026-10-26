package com.lovetee.wallet.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * wallet_transactions: the wallet ledger. One row per change of customer_profiles.wallet_balance, written by
 * WalletService only, in the transaction of the business action that caused it; wallet_balance = SUM(amount).
 */
@Entity
@Table(name = "wallet_transactions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WalletTransaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "wallet_transaction_id")
    private Integer walletTransactionId;

    @Column(name = "customer_id", nullable = false)
    private Long customerId;

    /** WalletTransactionType code. */
    @Column(name = "type", nullable = false, length = 30)
    private String type;

    /** Signed: + into the wallet, - out of it. */
    @Column(name = "amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;

    @Column(name = "balance_after", nullable = false, precision = 15, scale = 2)
    private BigDecimal balanceAfter;

    /** invoice | topup | withdrawal | adjust */
    @Column(name = "reference_type", length = 20)
    private String referenceType;

    @Column(name = "reference_id")
    private Integer referenceId;

    @Column(name = "note", length = 255)
    private String note;

    @Column(name = "created_by_account_id")
    private Integer createdByAccountId;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;
}
