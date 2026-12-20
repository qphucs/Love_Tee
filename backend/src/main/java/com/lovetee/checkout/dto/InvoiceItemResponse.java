package com.lovetee.checkout.dto;

import lombok.*;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InvoiceItemResponse {
    private Long invoiceDetailId;
    private String productName;
    private String sku;
    private String option;
    private Integer quantity;
    private BigDecimal unitPrice;
    /** Original price of one unit when sold at a discount (sale or pair price); null = no discount. */
    private BigDecimal originalUnitPrice;
    private BigDecimal lineTotal;
    /** Shared by the two lines of a pair ("Áo cặp"); null = bought on its own. */
    private String pairGroupId;
    /** Filled for lines of a custom request. */
    private Long customRequestId;
    private Long customRequestItemId;
    /** Gift of a gift voucher (0 ₫). */
    private boolean gift;
    /** Photo of the variant's colour (or the product's main one); null for custom shirts and sets. */
    private String imageUrl;
}
