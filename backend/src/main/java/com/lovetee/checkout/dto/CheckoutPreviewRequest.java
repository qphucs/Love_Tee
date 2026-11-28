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
    /** Address typed on the order when no saved address is chosen: geocoded like the invoice does. */
    private String receiverFullAddress;
    private List<String> voucherCodes;
    /** Cart lines ticked for this checkout. Missing = the whole cart; an empty list is refused (nothing selected). */
    private List<Long> cartItemIds;
    /** Ignored: the shipping fee is computed by the backend (same rule as invoice creation). Kept for older clients. */
    private BigDecimal shippingFee;
    /** Ignored: the couple of the signed-in customer is read by the backend. Kept for older clients. */
    private Integer coupleId;
}
