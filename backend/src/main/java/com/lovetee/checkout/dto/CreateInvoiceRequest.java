package com.lovetee.checkout.dto;

import lombok.*;

import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CreateInvoiceRequest {
    private Long addressId;
    private String recipientName;
    private String receiverPhone;
    private String receiverFullAddress;
    private List<String> voucherCodes;
    private String paymentMethod;
    private String note;
    /** Ignored: the couple of the signed-in customer is read by the backend. Kept for older clients. */
    private Integer coupleId;
}
