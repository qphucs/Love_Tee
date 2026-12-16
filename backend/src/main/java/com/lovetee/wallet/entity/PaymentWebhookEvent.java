package com.lovetee.wallet.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * payment_webhook_events: every transaction reported by the payment provider, recorded once
 * (UNIQUE provider + provider_transaction_id), so a webhook sent twice never credits a wallet twice.
 */
@Entity
@Table(name = "payment_webhook_events")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PaymentWebhookEvent {

    public static final String MATCHED = "matched";
    public static final String MISMATCH = "mismatch";
    public static final String LATE = "late";
    public static final String UNMATCHED = "unmatched";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "event_id")
    private Integer eventId;

    @Column(name = "provider", nullable = false, length = 20)
    private String provider;

    @Column(name = "provider_transaction_id", nullable = false, length = 100)
    private String providerTransactionId;

    @Column(name = "amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;

    @Column(name = "content", length = 500)
    private String content;

    @Column(name = "receiving_account", length = 30)
    private String receivingAccount;

    @Column(name = "transaction_time")
    private LocalDateTime transactionTime;

    @Column(name = "result", nullable = false, length = 20)
    private String result;

    @Column(name = "topup_id")
    private Integer topupId;

    /** The counter QR transfer (pos_transfer_requests) this transfer matched, if any. */
    @Column(name = "pos_transfer_id")
    private Integer posTransferId;

    @Column(name = "received_at", nullable = false)
    private LocalDateTime receivedAt;

    /** The online invoice the transfer text named (unmatched / mismatch transfers of an order), if any. */
    @Column(name = "invoice_id")
    private Long invoiceId;

    /** How the admin settled a transfer that needed it: wallet | bank | note; null = not settled (or nothing to do). */
    @Column(name = "resolution", length = 20)
    private String resolution;

    @Column(name = "resolved_customer_id")
    private Long resolvedCustomerId;

    /** Bank reference of the money sent back (resolution bank), unique. */
    @Column(name = "resolution_reference", length = 100)
    private String resolutionReference;

    @Column(name = "resolution_note", length = 255)
    private String resolutionNote;

    @Column(name = "resolved_by_account_id")
    private Integer resolvedByAccountId;

    @Column(name = "resolved_at")
    private LocalDateTime resolvedAt;

    public static final String RESOLVED_WALLET = "wallet";
    public static final String RESOLVED_BANK = "bank";
    public static final String RESOLVED_NOTE = "note";

    /**
     * Money nobody's order took: no top-up / invoice / counter transfer matched it, a second transfer for a settled
     * order, or an order transfer of another amount. A top-up of another amount is settled on the top-up itself.
     */
    public boolean needsResolution() {
        return UNMATCHED.equals(result) || (MISMATCH.equals(result) && topupId == null && posTransferId == null);
    }
}
