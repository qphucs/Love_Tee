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
    /**
     * Cart lines ticked for this order: only they are ordered and removed from the cart, the others stay in it.
     * Missing = the whole cart; an empty list is refused (nothing selected).
     */
    private List<Long> cartItemIds;
    /** cod | bank_transfer for the rest, or wallet when the wallet pays everything. */
    private String paymentMethod;
    /** Part paid from Ví LoveTee (VND, empty = 0; with paymentMethod "wallet" empty = the whole total). */
    private java.math.BigDecimal walletAmount;
    private String note;
    /** Ignored: the couple of the signed-in customer is read by the backend. Kept for older clients. */
    private Integer coupleId;
}
