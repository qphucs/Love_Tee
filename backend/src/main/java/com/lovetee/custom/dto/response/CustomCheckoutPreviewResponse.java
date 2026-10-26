package com.lovetee.custom.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** POST /custom-requests/{id}/checkout-preview: money of the invoice that would be created now. */
public record CustomCheckoutPreviewResponse(
        List<Item> items,
        BigDecimal subtotalAmount,
        BigDecimal customizationFee,
        BigDecimal discountAmount,
        BigDecimal shippingFee,
        BigDecimal grandTotal,
        LocalDateTime quoteExpiresAt,
        AppliedVoucher appliedVoucher,
        Receiver receiver) {

    public record Item(Long itemId, Integer displayOrder, String wearerLabel, String productName,
                       String size, String color, BigDecimal unitPrice) {
    }

    public record AppliedVoucher(Integer customerVoucherId, String code, BigDecimal discountAmount) {
    }

    /** Receiver to pre-fill: the request body when given, otherwise the customer's own profile. */
    public record Receiver(String receiverName, String receiverPhone, String receiverFullAddress) {
    }
}
