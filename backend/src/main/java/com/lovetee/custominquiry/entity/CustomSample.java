package com.lovetee.custominquiry.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** custom_samples: "Mẫu khách đã làm" shown on the custom page; the admin adds, edits and hides them (no delete). */
@Entity
@Table(name = "custom_samples")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CustomSample {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "sample_id")
    private Integer sampleId;

    @Column(name = "title", nullable = false, length = 150)
    private String title;

    /** Public image (/uploads/custom-samples/...). */
    @Column(name = "image_url", nullable = false, length = 500)
    private String imageUrl;

    @Column(name = "display_order", nullable = false)
    private Integer displayOrder;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
