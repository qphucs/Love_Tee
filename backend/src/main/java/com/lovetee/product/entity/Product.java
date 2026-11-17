package com.lovetee.product.entity;

import com.lovetee.category.Category;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "products")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Product {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "product_id")
    private Long productId;

    /** SP000001: PERSISTED computed column (migration 005), read back after the insert, never written. */
    @org.hibernate.annotations.Generated
    @Column(name = "product_code", insertable = false, updatable = false)
    private String productCode;

    @Column(name = "category_id", nullable = false)
    private Long categoryId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id", insertable = false, updatable = false)
    private Category category;

    @Column(name = "product_name", nullable = false, length = 200)
    private String productName;

    @Column(name = "slug", nullable = false, unique = true, length = 200)
    private String slug;

    @Column(name = "description", columnDefinition = "NVARCHAR(MAX)")
    private String description;

    @Column(name = "price_base", nullable = false, precision = 15, scale = 2)
    private BigDecimal priceBase;

    @Column(name = "allow_customization", nullable = false)
    @Builder.Default
    private Boolean allowCustomization = false;

    /** Can be bought as a pair (two shirts, each with its own size and colour). */
    @Column(name = "allow_pair", nullable = false)
    @Builder.Default
    private Boolean allowPair = false;

    /** Price of a pair; null = two times the general price. */
    @Column(name = "pair_price", precision = 15, scale = 2)
    private BigDecimal pairPrice;

    @Column(name = "is_active", nullable = false)
    @Builder.Default
    private Boolean isActive = true;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;

    @OneToMany(mappedBy = "product", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<ProductImage> images = new ArrayList<>();

    @OneToMany(mappedBy = "product", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<ProductVariant> variants = new ArrayList<>();

    public BigDecimal getEffectivePairPrice() {
        return pairPrice != null ? pairPrice : priceBase.multiply(BigDecimal.valueOf(2));
    }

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

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
