package com.lovetee.checkout.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/** One step of the invoice timeline (invoice_histories). */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class InvoiceHistoryResponse {
    private Long historyId;
    private String statusFrom;
    private String statusTo;
    private String statusToLabel;
    private String note;
    private Integer updatedByAccountId;
    private LocalDateTime createdAt;
}
