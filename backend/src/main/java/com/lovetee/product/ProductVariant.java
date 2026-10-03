package com.lovetee.product;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
@Table(name = "product_variants")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductVariant {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "variant_id")
    private Integer variantId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id")
    @JsonIgnore
    private Product product;

    private String sku;
    private String barcode;
    private String gender;
    private String size;
    private String color;

    @Column(name = "price_override")
    private BigDecimal priceOverride;

    @Column(name = "weight_g")
    private Integer weightG;

    @Column(name = "is_active")
    private Boolean isActive;
}
