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

    /** Sale price of one shirt bought on its own (NULL = no discount); under priceBase. See ProductPricing. */
    @Column(name = "sale_price", precision = 15, scale = 2)
    private BigDecimal salePrice;

    /** Optional window of salePrice (NULL = no limit), Vietnam time. */
    @Column(name = "sale_starts_at")
    private LocalDateTime saleStartsAt;

    @Column(name = "sale_ends_at")
    private LocalDateTime saleEndsAt;

    /** Also sold as a pair: 2 shirts of this product, each with its own size and colour ("Áo cặp" collection). */
    @Column(name = "allow_pair", nullable = false)
    @Builder.Default
    private Boolean allowPair = false;

    /** Sale price of one pair of two shirts at the shared price (NULL = a pair costs its two original prices). */
    @Column(name = "pair_price", precision = 15, scale = 2)
    private BigDecimal pairPrice;

    @Column(name = "pair_sale_starts_at")
    private LocalDateTime pairSaleStartsAt;

    @Column(name = "pair_sale_ends_at")
    private LocalDateTime pairSaleEndsAt;

    @Column(name = "allow_customization", nullable = false)
    @Builder.Default
    private Boolean allowCustomization = false;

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
