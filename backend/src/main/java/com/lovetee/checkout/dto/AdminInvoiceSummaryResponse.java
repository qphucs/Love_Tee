package com.lovetee.checkout.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** One row of the admin invoice list. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminInvoiceSummaryResponse {
    private Long invoiceId;
    private String invoiceCode;
    private String invoiceChannel;
    private String customerName;
    private String customerPhone;
    private Integer itemCount;
    /** true when at least one line comes from a custom request. */
    private Boolean hasCustomItems;
    private BigDecimal grandTotal;
    private String invoiceStatus;
    private String invoiceStatusLabel;
    private String paymentStatus;
    private String shippingStatus;
    private LocalDateTime createdAt;
}
