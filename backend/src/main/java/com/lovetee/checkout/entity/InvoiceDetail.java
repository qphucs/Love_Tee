package com.lovetee.checkout.entity;

import com.lovetee.product.entity.ProductVariant;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;

@Entity
@Table(name = "invoice_details")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InvoiceDetail {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "invoice_detail_id")
    private Long invoiceDetailId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "invoice_id", nullable = false)
    private Invoice invoice;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "variant_id")
    private ProductVariant variant;

    /** Set on the lines of the former custom request flow (historic orders keep the link). */
    @Column(name = "custom_request_id")
    private Long customRequestId;

    /** The shirt of the former custom request this line sells (historic orders). */
    @Column(name = "custom_request_item_id")
    private Long customRequestItemId;

    @Column(name = "product_name_snapshot", nullable = false, length = 200)
    private String productNameSnapshot;

    @Column(name = "sku_snapshot", length = 50)
    private String skuSnapshot;

    @Column(name = "option_snapshot", length = 255)
    private String optionSnapshot;

    @Column(name = "quantity", nullable = false)
    private Integer quantity;

    @Column(name = "unit_price", nullable = false, precision = 15, scale = 2)
    private BigDecimal unitPrice;

    @Column(name = "line_total", nullable = false, precision = 15, scale = 2)
    private BigDecimal lineTotal;

    /** Original price of one unit when it was sold at a discount (sale price or pair price); null = no discount. */
    @Column(name = "original_unit_price", precision = 15, scale = 2)
    private BigDecimal originalUnitPrice;

    /** Shared by the two lines of a pair bought together; null = sold on its own. */
    @Column(name = "pair_group_id", length = 36)
    private String pairGroupId;

    /** Gift line added by a gift voucher (unit price 0). */
    @Column(name = "is_gift", nullable = false)
    @Builder.Default
    private Boolean isGift = false;

    public boolean gift() {
        return Boolean.TRUE.equals(isGift);
    }
}
