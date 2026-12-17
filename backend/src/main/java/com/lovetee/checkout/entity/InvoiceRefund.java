package com.lovetee.checkout.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * invoice_refunds: money given back to the customer of an online order (a prepaid order cancelled, a delivered order
 * refunded). wallet = credited to Ví LoveTee at once (completed); bank_transfer = the shop transfers by hand to a
 * verified account of the customer (snapshot kept), pending until the admin enters the bank reference (used once).
 */
@Entity
@Table(name = "invoice_refunds")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InvoiceRefund {

    public static final String WALLET = "wallet";
    public static final String BANK_TRANSFER = "bank_transfer";
    /** Paid back in cash at the counter, out of the drawer of the open sales shift (completed at once). */
    public static final String CASH = "cash";
    public static final String PENDING = "pending";
    public static final String COMPLETED = "completed";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "refund_id")
    private Integer refundId;

    /** LTHT000001: PERSISTED computed column, read back after the insert. */
    @Generated
    @Column(name = "refund_code", insertable = false, updatable = false)
    private String refundCode;

    @Column(name = "invoice_id", nullable = false)
    private Long invoiceId;

    @Column(name = "customer_id")
    private Long customerId;

    @Column(name = "amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;

    @Column(name = "method", nullable = false, length = 20)
    private String method;

    @Column(name = "status", nullable = false, length = 20)
    private String status;

    @Column(name = "reason", length = 255)
    private String reason;

    @Column(name = "bank_account_id")
    private Integer bankAccountId;

    @Column(name = "bank_code", length = 20)
    private String bankCode;

    @Column(name = "bank_name", length = 100)
    private String bankName;

    @Column(name = "account_number", length = 30)
    private String accountNumber;

    @Column(name = "account_holder", length = 100)
    private String accountHolder;

    @Column(name = "transfer_reference", length = 100)
    private String transferReference;

    @Column(name = "created_by_account_id")
    private Integer createdByAccountId;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "processed_by_account_id")
    private Integer processedByAccountId;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;
}
