package com.lovetee.checkout.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** One row of the invoice list of the shop (admin and store staff). */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminInvoiceSummaryResponse {
    private Long invoiceId;
    private String invoiceCode;
    private String invoiceChannel;
    /** POS: the store of the sale. */
    private Integer storeId;
    private String storeName;
    private String customerName;
    private String customerPhone;
    /** CUS000123 when the invoice belongs to a customer profile. */
    private String customerCode;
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
