package com.lovetee.product.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;

@Entity
@Table(name = "product_variants")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductVariant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "variant_id")
    private Long variantId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id", nullable = false)
    @JsonIgnore
    private Product product;

    @Column(name = "sku", nullable = false, unique = true, length = 50)
    private String sku;

    /** Not used any more: the column keeps old values, nothing reads or writes it. */
    @Column(name = "barcode", length = 50)
    private String barcode;

    @Column(name = "gender", nullable = false, length = 10)
    private String gender;

    @Column(name = "size", nullable = false, length = 10)
    private String size;

    @Column(name = "color", nullable = false, length = 50)
    private String color;

    @Column(name = "price_override", precision = 15, scale = 2)
    private BigDecimal priceOverride;

    /** Cost of one unit (giá vốn): weighted average of the purchase prices; null = never bought with a price. */
    @Column(name = "cost_price", precision = 15, scale = 2)
    private BigDecimal costPrice;

    @Column(name = "weight_g", nullable = false)
    @Builder.Default
    private Integer weightG = 300;

    @Column(name = "is_active", nullable = false)
    @Builder.Default
    private Boolean isActive = true;

    public BigDecimal getEffectivePrice() {
        if (priceOverride != null && priceOverride.compareTo(BigDecimal.ZERO) > 0) {
            return priceOverride;
        }
        return product != null ? product.getPriceBase() : BigDecimal.ZERO;
    }
}
