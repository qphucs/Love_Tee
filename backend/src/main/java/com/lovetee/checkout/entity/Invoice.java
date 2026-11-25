package com.lovetee.checkout.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "invoices")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Invoice {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "invoice_id")
    private Long invoiceId;

    @Column(name = "invoice_code", nullable = false, unique = true, length = 50)
    private String invoiceCode;

    @Column(name = "invoice_channel", nullable = false, length = 20)
    @Builder.Default
    private String invoiceChannel = "online";

    /** POS: staff_profiles.staff_id of the seller. */
    @Column(name = "seller_staff_id")
    private Integer sellerStaffId;

    /** POS: pos_shifts.shift_id, only on counter sales made while cash-desk shifts existed (new sales: NULL). */
    @Column(name = "shift_id")
    private Integer shiftId;

    @Column(name = "customer_id")
    private Long customerId;

    @Column(name = "couple_id")
    private Integer coupleId;

    @Column(name = "buyer_name", length = 100)
    private String buyerName;

    @Column(name = "buyer_phone", length = 20)
    private String buyerPhone;

    @Column(name = "receiver_name", length = 100)
    private String receiverName;

    @Column(name = "receiver_phone", length = 20)
    private String receiverPhone;

    @Column(name = "receiver_full_address", columnDefinition = "NVARCHAR(MAX)")
    private String receiverFullAddress;

    @Column(name = "subtotal_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal subtotalAmount;

    @Column(name = "customization_fee", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal customizationFee = BigDecimal.ZERO;

    @Column(name = "discount_amount", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal discountAmount = BigDecimal.ZERO;

    @Column(name = "shipping_fee", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal shippingFee = BigDecimal.ZERO;

    /** Driving distance from the shop to the receiver (metres), measured when the order was created. */
    @Column(name = "shipping_distance_m")
    private Integer shippingDistanceM;

    /** Driving time of that route (seconds). */
    @Column(name = "shipping_duration_s")
    private Integer shippingDurationS;

    /** goong | osrm | estimate: which service measured the distance (estimate = province zone fallback). */
    @Column(name = "shipping_source", length = 20)
    private String shippingSource;

    @Column(name = "grand_total", nullable = false, precision = 15, scale = 2)
    private BigDecimal grandTotal;

    @Column(name = "invoice_status", nullable = false, length = 30)
    @Builder.Default
    private String invoiceStatus = "pending";

    @Column(name = "payment_status", nullable = false, length = 20)
    @Builder.Default
    private String paymentStatus = "unpaid";

    @Column(name = "shipping_status", nullable = false, length = 30)
    @Builder.Default
    private String shippingStatus = "pending";

    /** Online: carrier and tracking code, entered when the invoice moves to shipping. */
    @Column(name = "carrier_name", length = 100)
    private String carrierName;

    @Column(name = "tracking_code", length = 100)
    private String trackingCode;

    /**
     * Online order waiting for a bank transfer: until when it keeps its goods; the expiry job cancels it after that.
     * null = no limit (cash on delivery, wallet only, counter, finished orders).
     */
    @Column(name = "payment_expires_at")
    private LocalDateTime paymentExpiresAt;

    /** When the admins were reminded that this online order still waits for confirmation (once per order). */
    @Column(name = "confirm_reminded_at")
    private LocalDateTime confirmRemindedAt;

    @Column(name = "note", columnDefinition = "NVARCHAR(MAX)")
    private String note;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    /** When the invoice became completed (online: delivered; POS: sold). Revenue is counted on this date. */
    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @OneToMany(mappedBy = "invoice", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<InvoiceDetail> details = new ArrayList<>();

    @OneToMany(mappedBy = "invoice", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<PaymentTransaction> transactions = new ArrayList<>();

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    public void addDetail(InvoiceDetail detail) {
        details.add(detail);
        detail.setInvoice(this);
    }

    public void addTransaction(PaymentTransaction transaction) {
        transactions.add(transaction);
        transaction.setInvoice(this);
    }

    public boolean isPos() {
        return "pos".equals(invoiceChannel);
    }
}
