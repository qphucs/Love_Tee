package com.lovetee.custominquiry.entity;

import jakarta.persistence.*;
import lombok.*;

/**
 * custom_inquiry_images: a reference image of an inquiry. The file is kept in the private upload folder (never under
 * the public /uploads/**); only the owner and the admin download it through the API.
 */
@Entity
@Table(name = "custom_inquiry_images")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CustomInquiryImage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "image_id")
    private Integer imageId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "inquiry_id", nullable = false)
    private CustomInquiry inquiry;

    /** Path inside the private folder, e.g. custom-inquiries/2026/10/uuid.jpg. */
    @Column(name = "storage_key", nullable = false, length = 300)
    private String storageKey;

    @Column(name = "content_type", nullable = false, length = 50)
    private String contentType;

    @Column(name = "file_size", nullable = false)
    private Long fileSize;

    @Column(name = "display_order", nullable = false)
    private Integer displayOrder;
}
