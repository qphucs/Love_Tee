package com.lovetee.checkout.dto;

import lombok.*;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CancelInvoiceRequest {
    private String reason;

    /** Where the money already paid goes: wallet (default) | bank_transfer (refundBankAccountId = verified account). */
    private String refundMethod;

    private Integer refundBankAccountId;
}
