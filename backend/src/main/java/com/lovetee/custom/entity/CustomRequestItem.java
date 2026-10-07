package com.lovetee.custom.entity;

import com.lovetee.product.entity.ProductVariant;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;

/** custom_request_items: one shirt of a custom request (display_order 1 or 2). */
@Entity
@Table(name = "custom_request_items")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CustomRequestItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "item_id")
    private Long itemId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "custom_request_id", nullable = false)
    private CustomRequest customRequest;

    @Column(name = "display_order", nullable = false)
    private Integer displayOrder;

    @Column(name = "wearer_label", length = 50)
    private String wearerLabel;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "variant_id", nullable = false)
    private ProductVariant variant;

    @Convert(converter = CustomEnumConverters.TypeConverter.class)
    @Column(name = "custom_type", nullable = false, length = 20)
    private CustomType customType;

    @Convert(converter = CustomEnumConverters.PlacementConverter.class)
    @Column(name = "placement", nullable = false, length = 30)
    private CustomPlacement placement;

    @Column(name = "text_content", length = 100)
    private String textContent;

    /** Key of CustomFont. */
    @Column(name = "font_style", length = 50)
    private String fontStyle;

    /** #RRGGBB from CustomTextColor; null = contrast colour chosen by the preview. */
    @Column(name = "text_color", length = 7)
    private String textColor;

    @Column(name = "image_url", length = 500)
    private String imageUrl;

    @Column(name = "preview_url", length = 500)
    private String previewUrl;

    @Column(name = "estimated_item_fee", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal estimatedItemFee = BigDecimal.ZERO;
}
