package com.lovetee.voucher.service;

import com.lovetee.common.util.MoneyFormat;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.entity.VoucherDiscountType;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** Discount amount (rounded to whole dong) and the customer-facing description of a voucher. */
public final class VoucherDiscountCalculator {

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private VoucherDiscountCalculator() {
    }

    /**
     * percent: subtotal x % (HALF_UP to dong), capped by max_discount_amount; fixed: value, at most the subtotal;
     * free_shipping: the shipping fee, capped by max_discount_amount; gift: 0 (the gift is handled by the shop).
     */
    public static BigDecimal discount(Voucher voucher, BigDecimal subtotal, BigDecimal shippingFee) {
        BigDecimal goods = nonNegative(subtotal);
        BigDecimal amount = switch (voucher.discountTypeEnum()) {
            case PERCENT -> capped(goods.multiply(valueOf(voucher)).divide(HUNDRED, 0, RoundingMode.HALF_UP),
                    voucher.getMaxDiscountAmount());
            case FIXED -> valueOf(voucher).min(goods);
            case FREE_SHIPPING -> capped(nonNegative(shippingFee), voucher.getMaxDiscountAmount());
            case GIFT -> BigDecimal.ZERO;
        };
        return amount.setScale(0, RoundingMode.HALF_UP);
    }

    /** The value of the voucher without its cap: "Giảm 10%", "Giảm 50.000 ₫", "Miễn phí ship", "Quà tặng". */
    public static String shortLabel(Voucher voucher) {
        return switch (voucher.discountTypeEnum()) {
            case PERCENT -> "Giảm " + valueOf(voucher).stripTrailingZeros().toPlainString() + "%";
            case FIXED -> "Giảm " + MoneyFormat.vnd(valueOf(voucher));
            case FREE_SHIPPING -> "Miễn phí ship";
            case GIFT -> "Quà tặng";
        };
    }

    /** What the customer sees next to a code: "LOVE10 - Giảm 10%", "SALE50 - Giảm 50.000 ₫". */
    public static String label(Voucher voucher) {
        return voucher.getCode() + " - " + shortLabel(voucher);
    }

    /** "Giảm 10% tối đa 100.000 ₫", "Giảm 50.000 ₫", "Miễn phí vận chuyển tối đa 30.000 ₫", "Quà tặng kèm đơn hàng". */
    public static String describe(Voucher voucher) {
        return describe(voucher, null);
    }

    /** As {@link #describe(Voucher)}; a gift voucher names its gift: "Tặng Móc khoá đôi × 2". */
    public static String describe(Voucher voucher, String giftName) {
        BigDecimal max = voucher.getMaxDiscountAmount();
        String maxText = max != null && max.signum() > 0 ? " tối đa " + MoneyFormat.vnd(max) : "";
        return switch (voucher.discountTypeEnum()) {
            case PERCENT -> "Giảm " + valueOf(voucher).stripTrailingZeros().toPlainString() + "%" + maxText;
            case FIXED -> "Giảm " + MoneyFormat.vnd(valueOf(voucher));
            case FREE_SHIPPING -> "Miễn phí vận chuyển" + maxText;
            case GIFT -> giftName == null || giftName.isBlank() ? "Quà tặng kèm đơn hàng"
                    : "Tặng " + giftName + (voucher.getGiftQuantity() != null && voucher.getGiftQuantity() > 1
                        ? " × " + voucher.getGiftQuantity() : "");
        };
    }

    /** "Đơn từ 300.000 ₫" or "Tất cả đơn hàng". */
    public static String conditions(Voucher voucher) {
        BigDecimal min = voucher.getMinInvoiceValue();
        return min != null && min.signum() > 0 ? "Đơn từ " + MoneyFormat.vnd(min) : "Tất cả đơn hàng";
    }

    /** What the customer sees: "Giảm 10% tối đa 100.000 ₫ cho đơn từ 300.000 ₫". */
    public static String customerText(Voucher voucher) {
        BigDecimal min = voucher.getMinInvoiceValue();
        String suffix = min != null && min.signum() > 0 ? " cho đơn từ " + MoneyFormat.vnd(min) : " cho tất cả đơn hàng";
        return describe(voucher) + suffix;
    }

    public static boolean reducesGoods(Voucher voucher) {
        return voucher.discountTypeEnum().reducesGoods();
    }

    public static boolean isFreeShipping(Voucher voucher) {
        return voucher.discountTypeEnum() == VoucherDiscountType.FREE_SHIPPING;
    }

    private static BigDecimal capped(BigDecimal amount, BigDecimal max) {
        return max != null && max.signum() > 0 && amount.compareTo(max) > 0 ? max : amount;
    }

    private static BigDecimal valueOf(Voucher voucher) {
        return nonNegative(voucher.getDiscountValue());
    }

    private static BigDecimal nonNegative(BigDecimal value) {
        return value == null || value.signum() < 0 ? BigDecimal.ZERO : value;
    }
}
