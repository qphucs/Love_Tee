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
    private BigDecimal lineTotal;
    /** Filled for lines of a custom request. */
    private Long customRequestId;
    private Long customRequestItemId;
}
