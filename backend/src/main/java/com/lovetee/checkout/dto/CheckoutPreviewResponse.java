package com.lovetee.checkout.dto;

import lombok.*;

import java.math.BigDecimal;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CheckoutPreviewResponse {
    private BigDecimal subtotalAmount;
    private BigDecimal customizationFee;
    private BigDecimal discountAmount;
    private BigDecimal shippingFee;
    private BigDecimal grandTotal;
    private List<AppliedVoucherResponse> appliedVouchers;
    private ReceiverInfoResponse receiver;
}
