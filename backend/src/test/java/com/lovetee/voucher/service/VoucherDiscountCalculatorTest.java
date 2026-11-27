package com.lovetee.voucher.service;

import com.lovetee.voucher.entity.Voucher;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class VoucherDiscountCalculatorTest {

    private static Voucher voucher(String type, long value, Long max, long min) {
        Voucher voucher = new Voucher();
        voucher.setCode("TEST");
        voucher.setDiscountType(type);
        voucher.setDiscountValue(BigDecimal.valueOf(value));
        voucher.setMaxDiscountAmount(max == null ? null : BigDecimal.valueOf(max));
        voucher.setMinInvoiceValue(BigDecimal.valueOf(min));
        return voucher;
    }

    private static BigDecimal discount(Voucher voucher, long subtotal, Long shipping) {
        return VoucherDiscountCalculator.discount(voucher, BigDecimal.valueOf(subtotal),
                shipping == null ? null : BigDecimal.valueOf(shipping));
    }

    @Test
    void percentIsRoundedHalfUpToWholeDong() {
        assertThat(discount(voucher("percent", 10, null, 0), 599_995, 30_000L)).isEqualByComparingTo("60000");
        assertThat(discount(voucher("percent", 5, null, 0), 333_333, 30_000L)).isEqualByComparingTo("16667");
        assertThat(discount(voucher("percent", 12, 150_000L, 0), 410_004, 0L).scale()).isZero();
    }

    @Test
    void percentIsCappedByTheMaximum() {
        assertThat(discount(voucher("percent", 20, 300_000L, 0), 2_000_000, 0L)).isEqualByComparingTo("300000");
        assertThat(discount(voucher("percent", 10, 100_000L, 0), 600_000, 0L)).isEqualByComparingTo("60000");
    }

    @Test
    void fixedNeverExceedsTheSubtotal() {
        assertThat(discount(voucher("fixed", 100_000, null, 0), 80_000, 30_000L)).isEqualByComparingTo("80000");
        assertThat(discount(voucher("fixed", 50_000, null, 0), 200_000, 30_000L)).isEqualByComparingTo("50000");
    }

    @Test
    void freeShippingTakesTheShippingFeeUpToTheMaximum() {
        assertThat(discount(voucher("free_shipping", 30_000, 20_000L, 0), 300_000, 30_000L)).isEqualByComparingTo("20000");
        assertThat(discount(voucher("free_shipping", 30_000, null, 0), 300_000, 30_000L)).isEqualByComparingTo("30000");
        assertThat(discount(voucher("free_shipping", 30_000, 30_000L, 0), 600_000, 0L)).isEqualByComparingTo("0");
        assertThat(discount(voucher("free_shipping", 30_000, 30_000L, 0), 300_000, null)).isEqualByComparingTo("0");
    }

    @Test
    void giftTakesNothingOff() {
        assertThat(discount(voucher("gift", 0, null, 0), 500_000, 30_000L)).isEqualByComparingTo("0");
    }

    @Test
    void customerTextDescribesTheVoucher() {
        assertThat(VoucherDiscountCalculator.customerText(voucher("percent", 10, 100_000L, 300_000)))
                .isEqualTo("Giảm 10% tối đa 100.000 ₫ cho đơn từ 300.000 ₫");
        assertThat(VoucherDiscountCalculator.customerText(voucher("fixed", 50_000, null, 0)))
                .isEqualTo("Giảm 50.000 ₫ cho tất cả đơn hàng");
    }

    @Test
    void labelShowsTheCodeAndTheValueWithoutTheCap() {
        Voucher percent = voucher("percent", 10, 100_000L, 300_000);
        percent.setCode("LOVE10");
        assertThat(VoucherDiscountCalculator.label(percent)).isEqualTo("LOVE10 - Giảm 10%");
        Voucher fixed = voucher("fixed", 50_000, null, 0);
        fixed.setCode("SALE50");
        assertThat(VoucherDiscountCalculator.label(fixed)).startsWith("SALE50 - Giảm 50.000");
        assertThat(VoucherDiscountCalculator.shortLabel(voucher("free_shipping", 30_000, 30_000L, 0))).isEqualTo("Miễn phí ship");
        assertThat(VoucherDiscountCalculator.shortLabel(voucher("gift", 0, null, 0))).isEqualTo("Quà tặng");
    }
}
