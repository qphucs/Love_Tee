package com.lovetee.returnrequest;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;
import org.hibernate.generator.EventType;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** return_requests (migration 036): a customer asks to send back goods of a delivered online order. */
@Entity
@Table(name = "return_requests")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReturnRequest {

    public static final String PENDING = "pending";
    public static final String APPROVED = "approved";
    public static final String REJECTED = "rejected";
    public static final String COMPLETED = "completed";
    public static final String CANCELLED = "cancelled";
    public static final String CHANGE_MIND = "change_mind";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "request_id")
    private Integer requestId;

    @Generated(event = EventType.INSERT)
    @Column(name = "request_code", insertable = false, updatable = false)
    private String requestCode;

    @Column(name = "invoice_id", nullable = false)
    private Integer invoiceId;

    @Column(name = "customer_id", nullable = false)
    private Integer customerId;

    @Column(name = "status", nullable = false, length = 20)
    private String status;

    @Column(name = "reason_type", nullable = false, length = 20)
    private String reasonType;

    @Column(name = "reason", nullable = false, length = 255)
    private String reason;

    @Column(name = "refund_method", nullable = false, length = 20)
    private String refundMethod;

    @Column(name = "bank_account_id")
    private Integer bankAccountId;

    @Column(name = "reject_reason", length = 255)
    private String rejectReason;

    @Column(name = "processed_by_account_id")
    private Integer processedByAccountId;

    @Column(name = "processed_at")
    private LocalDateTime processedAt;

    @Column(name = "return_id")
    private Integer returnId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @ElementCollection
    @CollectionTable(name = "return_request_lines", joinColumns = @JoinColumn(name = "request_id"))
    @Builder.Default
    private List<Line> lines = new ArrayList<>();

    @ElementCollection
    @CollectionTable(name = "return_request_images", joinColumns = @JoinColumn(name = "request_id"))
    @OrderBy("storageKey")
    @Builder.Default
    private List<Image> images = new ArrayList<>();

    @Embeddable
    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Line {
        @Column(name = "invoice_detail_id", nullable = false)
        private Integer invoiceDetailId;
        @Column(name = "quantity", nullable = false)
        private Integer quantity;
    }

    @Embeddable
    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Image {
        @Column(name = "storage_key", nullable = false, length = 255)
        private String storageKey;
        @Column(name = "content_type", nullable = false, length = 50)
        private String contentType;
    }
}
