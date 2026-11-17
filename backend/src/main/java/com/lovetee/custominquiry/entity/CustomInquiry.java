package com.lovetee.custominquiry.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * custom_inquiries: a custom T-shirt idea sent by a customer (reference images, quick choices, description, contact).
 * The shop only accepts it (then calls the customer and works outside the website) or cancels it with a reason.
 */
@Entity
@Table(name = "custom_inquiries")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CustomInquiry {

    public static final String PENDING = "pending";
    public static final String ACCEPTED = "accepted";
    public static final String CANCELLED = "cancelled";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "inquiry_id")
    private Integer inquiryId;

    /** LTC000001: PERSISTED computed column, read back after the insert. */
    @Generated
    @Column(name = "inquiry_code", insertable = false, updatable = false)
    private String inquiryCode;

    @Column(name = "customer_id", nullable = false)
    private Long customerId;

    @Column(name = "status", nullable = false, length = 20)
    private String status;

    /** single | couple | group */
    @Column(name = "quantity_type", nullable = false, length = 10)
    private String quantityType;

    @Column(name = "group_size")
    private Integer groupSize;

    @Column(name = "sizes", length = 200)
    private String sizes;

    @Column(name = "shirt_color", length = 50)
    private String shirtColor;

    /** print_text | print_image | embroidery | unsure */
    @Column(name = "custom_style", length = 20)
    private String customStyle;

    @Column(name = "needed_by")
    private LocalDate neededBy;

    @Column(name = "description", nullable = false, length = 2000)
    private String description;

    @Column(name = "note", length = 1000)
    private String note;

    @Column(name = "contact_name", nullable = false, length = 100)
    private String contactName;

    @Column(name = "contact_phone", nullable = false, length = 15)
    private String contactPhone;

    @Column(name = "zalo_phone", length = 15)
    private String zaloPhone;

    /** Sample chosen with "Tôi muốn giống mẫu này"; title and image are snapshots (the sample may be hidden later). */
    @Column(name = "sample_id")
    private Integer sampleId;

    @Column(name = "sample_title", length = 150)
    private String sampleTitle;

    @Column(name = "sample_image_url", length = 500)
    private String sampleImageUrl;

    @Column(name = "cancel_reason", length = 500)
    private String cancelReason;

    @Column(name = "processed_by_account_id")
    private Integer processedByAccountId;

    @Column(name = "processed_at")
    private LocalDateTime processedAt;

    /** Random id of the form sent by the browser: pressing "Gửi" twice creates one inquiry. */
    @Column(name = "client_token", length = 36)
    private String clientToken;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @OneToMany(mappedBy = "inquiry", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("displayOrder ASC")
    @Builder.Default
    private List<CustomInquiryImage> images = new ArrayList<>();

    public void addImage(CustomInquiryImage image) {
        image.setInquiry(this);
        images.add(image);
    }
}
