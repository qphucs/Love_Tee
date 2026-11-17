package com.lovetee.checkout.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "payment_transactions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PaymentTransaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "payment_transaction_id")
    private Long paymentTransactionId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "invoice_id", nullable = false)
    private Invoice invoice;

    @Column(name = "payment_method", nullable = false, length = 30)
    private String paymentMethod;

    @Column(name = "amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;

    /** Cash payments at the counter: money handed over by the customer and the change given back. */
    @Column(name = "cash_given", precision = 15, scale = 2)
    private BigDecimal cashGiven;

    @Column(name = "change_amount", precision = 15, scale = 2)
    private BigDecimal changeAmount;

    /** Bank reference of a transfer (unique: the same bank transaction cannot pay two orders). */
    @Column(name = "provider_transaction_id", length = 100)
    private String providerTransactionId;

    @Column(name = "transaction_note", length = 255)
    private String transactionNote;

    @Column(name = "status", nullable = false, length = 20)
    @Builder.Default
    private String status = "pending";

    @Column(name = "paid_at")
    private LocalDateTime paidAt;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = LocalDateTime.now();
        }
    }
}
