package com.lovetee.checkout.dto;

import lombok.*;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CancelInvoiceRequest {
    private String reason;
}
