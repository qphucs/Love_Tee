package com.lovetee.voucher.dto.response;

import com.lovetee.voucher.entity.VoucherDiscountType;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Item of GET /checkout/vouchers: vouchers the customer could use for this
 * order (own and couple vouchers, public codes not used yet). eligible = false with the reason when it cannot be used
 * for this order; discountAmount: the discount for this order; recommended: biggest discount of its kind.
 * minInvoiceValue / discountIfReached: only when the subtotal is below the voucher's minimum and the voucher would be
 * usable at that minimum: the minimum and the discount it gives there ("Gợi ý mua thêm" at the counter); null otherwise.
 */
public record AvailableVoucherResponse(
        Integer voucherId,
        Integer customerVoucherId,
        String code,
        String title,
        String discountType,
        String summary,
        String conditions,
        Boolean isCoupleOnly,
        String source,
        String milestoneName,
        LocalDateTime expiresAt,
        boolean eligible,
        String reason,
        BigDecimal discountAmount,
        boolean recommended,
        BigDecimal minInvoiceValue,
        BigDecimal discountIfReached,
        /** "LOVE10 - Giảm 10%", "SALE50 - Giảm 50.000 ₫" (code and value, shown to the customer). */
        String label,
        /** discount | shipping | gift and its label ("Giảm giá đơn hàng", "Miễn phí vận chuyển", "Quà tặng"). */
        String group,
        String groupLabel,
        /** all | online | pos */
        String channel,
        Boolean firstOrderOnly,
        /** Gift vouchers only. */
        VoucherGiftResponse gift) {

    public AvailableVoucherResponse(Integer voucherId, Integer customerVoucherId, String code, String title,
                                    String discountType, String summary, String conditions, Boolean isCoupleOnly,
                                    String source, String milestoneName, LocalDateTime expiresAt, boolean eligible,
                                    String reason, BigDecimal discountAmount, boolean recommended,
                                    BigDecimal minInvoiceValue, BigDecimal discountIfReached, String label) {
        this(voucherId, customerVoucherId, code, title, discountType, summary, conditions, isCoupleOnly, source,
                milestoneName, expiresAt, eligible, reason, discountAmount, recommended, minInvoiceValue,
                discountIfReached, label, VoucherDiscountType.fromCode(discountType).group().getCode(),
                VoucherDiscountType.fromCode(discountType).group().getLabel(), null, null, null);
    }

    /** The same option, no longer usable for the given reason. */
    public AvailableVoucherResponse notUsable(String why) {
        return new AvailableVoucherResponse(voucherId, customerVoucherId, code, title, discountType, summary, conditions,
                isCoupleOnly, source, milestoneName, expiresAt, false, why, BigDecimal.ZERO, false, null, null, label,
                group, groupLabel, channel, firstOrderOnly, gift);
    }

    public AvailableVoucherResponse(Integer voucherId, Integer customerVoucherId, String code, String title,
                                    String discountType, String summary, String conditions, Boolean isCoupleOnly,
                                    String source, String milestoneName, LocalDateTime expiresAt, boolean eligible,
                                    String reason, BigDecimal discountAmount, boolean recommended,
                                    BigDecimal minInvoiceValue, BigDecimal discountIfReached) {
        this(voucherId, customerVoucherId, code, title, discountType, summary, conditions, isCoupleOnly, source,
                milestoneName, expiresAt, eligible, reason, discountAmount, recommended, minInvoiceValue,
                discountIfReached, code);
    }
}
