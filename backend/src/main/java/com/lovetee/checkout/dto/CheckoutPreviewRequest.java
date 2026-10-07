package com.lovetee.checkout.dto;

import lombok.*;

import java.math.BigDecimal;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CheckoutPreviewRequest {
    private Long addressId;
    private List<String> voucherCodes;
    private BigDecimal shippingFee;
    /** Ignored: the couple of the signed-in customer is read by the backend. Kept for older clients. */
    private Integer coupleId;
}
