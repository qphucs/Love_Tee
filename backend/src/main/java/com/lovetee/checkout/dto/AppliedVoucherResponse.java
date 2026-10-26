package com.lovetee.checkout.dto;

import lombok.*;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AppliedVoucherResponse {
    private Integer voucherId;
    private Integer customerVoucherId;
    private String code;
    private String discountType;
    private BigDecimal discountAmount;
}
