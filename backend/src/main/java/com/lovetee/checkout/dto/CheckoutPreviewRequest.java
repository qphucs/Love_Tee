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
    private Integer coupleId;
}
