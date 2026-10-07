package com.lovetee.custom.entity;

import com.lovetee.product.entity.Product;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** custom_requests: one custom couple set (1 or 2 shirts of the same product). */
@Entity
@Table(name = "custom_requests")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CustomRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "custom_request_id")
    private Long customRequestId;

    @Column(name = "request_code", nullable = false, unique = true, length = 50)
    private String requestCode;

    @Column(name = "customer_id", nullable = false)
    private Long customerId;

    @Column(name = "couple_id")
    private Integer coupleId;

    @Column(name = "product_id", nullable = false)
    private Long productId;

    /** Read-only view of product_id for names and thumbnails. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id", insertable = false, updatable = false)
    private Product product;

    @Convert(converter = CustomEnumConverters.StatusConverter.class)
    @Column(name = "status", nullable = false, length = 30)
    private CustomRequestStatus status;

    @Column(name = "customer_note", length = 1000)
    private String customerNote;

    @Column(name = "staff_note", length = 1000)
    private String staffNote;

    /** Custom fee computed by the system from custom_fee_rules (sum of the items). */
    @Column(name = "estimated_fee", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal estimatedFee = BigDecimal.ZERO;

    /** Final custom fee set by staff on approval. */
    @Column(name = "extra_fee", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal extraFee = BigDecimal.ZERO;

    @Column(name = "revision_count", nullable = false)
    @Builder.Default
    private Integer revisionCount = 0;

    @Column(name = "handled_by_account_id")
    private Integer handledByAccountId;

    @Column(name = "approved_at")
    private LocalDateTime approvedAt;

    @Column(name = "quote_expires_at")
    private LocalDateTime quoteExpiresAt;

    /** Current invoice of the request; it may have been cancelled since (see InvoiceStatus.isInEffect). */
    @Column(name = "invoice_id")
    private Long invoiceId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @OneToMany(mappedBy = "customRequest", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("displayOrder ASC")
    @Builder.Default
    private List<CustomRequestItem> items = new ArrayList<>();

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        if (createdAt == null) {
            createdAt = now;
        }
        if (updatedAt == null) {
            updatedAt = now;
        }
    }

    public void addItem(CustomRequestItem item) {
        items.add(item);
        item.setCustomRequest(this);
    }
}
