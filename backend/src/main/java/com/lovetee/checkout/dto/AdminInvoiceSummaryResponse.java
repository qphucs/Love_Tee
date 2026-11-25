package com.lovetee.checkout.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** One row of the invoice list of the shop (admin and staff). */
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
    /** Value of the goods given back at the counter (đổi / trả), null when none: "Đã trả 1 phần / hết" in the list. */
    private BigDecimal returnedAmount;
}
