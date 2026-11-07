package com.lovetee.customer.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "customer_profiles")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CustomerProfile {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "customer_id")
    private Long customerId;

    /** Null for walk-in customers created at the POS without an online account. */
    @Column(name = "account_id")
    private Integer accountId;

    @Column(name = "customer_code", nullable = false, unique = true, length = 50)
    private String customerCode;

    @Column(name = "full_name", nullable = false, length = 100)
    private String fullName;

    @Column(name = "phone", length = 20)
    private String phone;

    @Column(name = "email")
    private String email;

    /** male, female, other (CK_customer_profiles_gender). */
    @Column(name = "gender", length = 10)
    private String gender;

    @Column(name = "dob")
    private LocalDate dob;

    @Column(name = "total_points", nullable = false)
    @Builder.Default
    private Integer totalPoints = 0;

    /** active, blocked, deleted (CK_customer_profiles_status). */
    @Column(name = "status", nullable = false, length = 20)
    @Builder.Default
    private String status = "active";

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;

    /** Public URL of the profile picture (/uploads/avatars/...), null = initials. */
    @Column(name = "avatar_url", length = 500)
    private String avatarUrl;

    /**
     * ID LoveTee "LT-XXXXXX": random, unique, given to the partner to be invited. Null for walk-in customers without
     * an account (they cannot invite nor be invited). Never derived from customer_code (sequential, easy to guess).
     */
    @Column(name = "love_id", length = 12)
    private String loveId;

    /**
     * Ví LoveTee balance (VND, never negative). Read-only here: only WalletService changes it, with an UPDATE under a row
     * lock and a ledger row, so saving a profile loaded earlier can never write an old balance back.
     */
    @Column(name = "wallet_balance", insertable = false, updatable = false, precision = 15, scale = 2)
    private java.math.BigDecimal walletBalance;

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
