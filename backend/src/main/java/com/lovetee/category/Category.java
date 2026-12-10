package com.lovetee.category;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;

import java.time.LocalDateTime;

@Entity
@Table(name = "categories")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Category {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "category_id")
    private Integer categoryId;

    /** DM0001: PERSISTED computed column (migration 005), read back after the insert, never written. */
    @Generated
    @Column(name = "category_code", insertable = false, updatable = false)
    private String categoryCode;

    @Column(name = "category_name")
    private String categoryName;

    private String slug;

    /** Hidden category of the gift items (migration 029): never listed, never chosen for a product. */
    public static final String GIFT_SLUG = "qua-tang-he-thong";

    public boolean isGiftCategory() {
        return GIFT_SLUG.equals(slug);
    }

    @Column(name = "parent_id")
    private Integer parentId;

    /** Uploaded image (/uploads/categories/...) or an http(s) URL; required for new categories. */
    @Column(name = "image_url", length = 500)
    private String imageUrl;

    @Column(name = "is_active")
    private Boolean isActive;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        if (createdAt == null) {
            createdAt = now;
        }
        updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
