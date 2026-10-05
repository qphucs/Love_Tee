package com.lovetee.checkout.dto;

import lombok.*;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CreateInvoiceResponse {
    private Long invoiceId;
    private String invoiceCode;
    private String invoiceStatus;
    private String paymentStatus;
    private BigDecimal grandTotal;
}
