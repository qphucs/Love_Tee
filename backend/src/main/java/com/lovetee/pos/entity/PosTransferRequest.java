package com.lovetee.pos.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * pos_transfer_requests: a QR bank transfer at the counter. The screen shows a VietQR of the shop account with the
 * amount and transfer_code (LTQ000123) as transfer text; the payment provider's webhook reports the money (paid), and
 * the counter invoice that takes it records invoice_id (used), so one transfer pays one invoice only.
 */
@Entity
@Table(name = "pos_transfer_requests")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PosTransferRequest {

    public static final String PENDING = "pending";
    public static final String PAID = "paid";
    public static final String MISMATCH = "mismatch";
    public static final String USED = "used";
    public static final String EXPIRED = "expired";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "transfer_id")
    private Integer transferId;

    /** LTQ000001: PERSISTED computed column, read back after the insert. */
    @Generated
    @Column(name = "transfer_code", insertable = false, updatable = false)
    private String transferCode;

    @Column(name = "amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;

    @Column(name = "status", nullable = false, length = 20)
    private String status;

    @Column(name = "created_by_account_id", nullable = false)
    private Integer createdByAccountId;

    @Column(name = "provider", length = 30)
    private String provider;

    @Column(name = "provider_transaction_id", length = 100)
    private String providerTransactionId;

    @Column(name = "received_amount", precision = 15, scale = 2)
    private BigDecimal receivedAmount;

    @Column(name = "paid_at")
    private LocalDateTime paidAt;

    @Column(name = "invoice_id")
    private Integer invoiceId;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;
}
