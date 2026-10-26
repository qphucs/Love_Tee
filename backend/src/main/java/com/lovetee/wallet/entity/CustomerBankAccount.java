package com.lovetee.wallet.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * customer_bank_accounts: bank accounts linked by a customer (withdrawals, refunds by transfer). The holder must be the
 * customer (same name as the profile, compared without marks); only verified accounts receive money. Soft delete.
 */
@Entity
@Table(name = "customer_bank_accounts")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CustomerBankAccount {

    public static final String PENDING_VERIFICATION = "pending_verification";
    public static final String VERIFIED = "verified";
    public static final String REJECTED = "rejected";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "bank_account_id")
    private Integer bankAccountId;

    @Column(name = "customer_id", nullable = false)
    private Long customerId;

    @Column(name = "bank_code", nullable = false, length = 20)
    private String bankCode;

    @Column(name = "bank_name", nullable = false, length = 100)
    private String bankName;

    /** Digits only, 6 to 19. */
    @Column(name = "account_number", nullable = false, length = 19)
    private String accountNumber;

    /** IN HOA KHÔNG DẤU (normalized when saved). */
    @Column(name = "account_holder", nullable = false, length = 100)
    private String accountHolder;

    @Column(name = "is_default", nullable = false)
    @Builder.Default
    private Boolean isDefault = false;

    @Column(name = "status", nullable = false, length = 30)
    @Builder.Default
    private String status = PENDING_VERIFICATION;

    @Column(name = "is_active", nullable = false)
    @Builder.Default
    private Boolean isActive = true;

    @Column(name = "verified_at")
    private LocalDateTime verifiedAt;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public boolean isVerified() {
        return VERIFIED.equals(status);
    }
}
