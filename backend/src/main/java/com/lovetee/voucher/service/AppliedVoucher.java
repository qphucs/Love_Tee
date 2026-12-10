package com.lovetee.voucher.service;

import java.math.BigDecimal;

/**
 * A voucher accepted for an order. customerVoucherId is null for a public code never issued to the customer.
 * label: "LOVE10 - Giảm 10%" (code and value); the code alone when it was not given. giftVariantId / giftQuantity:
 * gift vouchers only, the gift handed over with the order (added to the invoice as a 0 ₫ line).
 */
public record AppliedVoucher(Integer voucherId, Integer customerVoucherId, String code, String discountType,
                             BigDecimal discountAmount, String label, Integer giftVariantId, Integer giftQuantity) {

    public AppliedVoucher(Integer voucherId, Integer customerVoucherId, String code, String discountType,
                          BigDecimal discountAmount, String label) {
        this(voucherId, customerVoucherId, code, discountType, discountAmount, label, null, null);
    }

    public AppliedVoucher(Integer voucherId, Integer customerVoucherId, String code, String discountType,
                          BigDecimal discountAmount) {
        this(voucherId, customerVoucherId, code, discountType, discountAmount, code);
    }

    /** A gift voucher: the gift line (unit price 0) to add to the invoice. */
    public boolean hasGift() {
        return giftVariantId != null && giftQuantity != null && giftQuantity > 0;
    }
}
