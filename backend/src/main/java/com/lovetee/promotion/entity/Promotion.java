package com.lovetee.promotion.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.LinkedHashSet;
import java.util.Set;

/**
 * A sale campaign ("Chương trình giảm giá"): one percentage off for its products during [startsAt, endsAt).
 * The discounted price is the price before vouchers.
 */
@Entity
@Table(name = "promotions")
@Getter
@Setter
public class Promotion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "promotion_id")
    private Integer promotionId;

    @Column(name = "promotion_name", nullable = false, length = 200)
    private String promotionName;

    @Column(name = "discount_percent", nullable = false)
    private Integer discountPercent;

    @Column(name = "starts_at", nullable = false)
    private LocalDateTime startsAt;

    @Column(name = "ends_at", nullable = false)
    private LocalDateTime endsAt;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @Column(name = "created_by_account_id")
    private Integer createdByAccountId;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "promotion_products", joinColumns = @JoinColumn(name = "promotion_id"))
    @Column(name = "product_id")
    private Set<Long> productIds = new LinkedHashSet<>();

    /** promotions.promotion_code (computed by the database): KM + 6 digits of the id. */
    public String code() {
        return codeOf(promotionId);
    }

    public static String codeOf(Integer id) {
        return id == null ? null : "KM" + String.format("%06d", id);
    }
}
