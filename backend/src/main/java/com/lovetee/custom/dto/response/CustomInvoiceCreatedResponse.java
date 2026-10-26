package com.lovetee.custom.dto.response;

import java.math.BigDecimal;

/** Result of POST /custom-requests/{id}/invoice. */
public record CustomInvoiceCreatedResponse(Long invoiceId, String invoiceCode, String invoiceStatus, String paymentStatus,
                                           BigDecimal grandTotal) {
}
