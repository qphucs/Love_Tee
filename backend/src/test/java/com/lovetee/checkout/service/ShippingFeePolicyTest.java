package com.lovetee.checkout.service;

import com.lovetee.checkout.service.ShippingFeePolicy.ShippingQuote;
import com.lovetee.checkout.service.ShippingFeePolicy.Zone;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

/** Shipping fee by zone (shop in Hà Nội) and weight, free from 499.000 ₫. */
class ShippingFeePolicyTest {

    private final ShippingFeePolicy policy = new ShippingFeePolicy("01", BigDecimal.valueOf(499_000));

    private static BigDecimal vnd(long amount) {
        return BigDecimal.valueOf(amount);
    }

    @Test
    void theZoneComesFromTheProvince() {
        assertThat(policy.zoneOf("01")).isEqualTo(Zone.SAME_PROVINCE);   // Hà Nội
        assertThat(policy.zoneOf("24")).isEqualTo(Zone.SAME_REGION);     // Bắc Ninh
        assertThat(policy.zoneOf("79")).isEqualTo(Zone.OTHER_REGION);    // Hồ Chí Minh
        assertThat(policy.zoneOf("48")).isEqualTo(Zone.OTHER_REGION);    // Đà Nẵng
        assertThat(policy.zoneOf(null)).isEqualTo(Zone.UNKNOWN);
        assertThat(policy.zoneOf("99")).isEqualTo(Zone.UNKNOWN);
    }

    @Test
    void baseFeeByZoneUpTo500Grams() {
        assertThat(policy.quote(vnd(200_000), "01", 300).fee()).isEqualByComparingTo("20000");
        assertThat(policy.quote(vnd(200_000), "24", 500).fee()).isEqualByComparingTo("30000");
        assertThat(policy.quote(vnd(200_000), "79", 300).fee()).isEqualByComparingTo("40000");
        assertThat(policy.quote(vnd(200_000), null, 300).fee()).isEqualByComparingTo("30000");
    }

    @Test
    void fiveThousandPerStartedHalfKiloAboveTheFirst500Grams() {
        assertThat(policy.quote(vnd(200_000), "01", 501).fee()).isEqualByComparingTo("25000");
        assertThat(policy.quote(vnd(200_000), "01", 1000).fee()).isEqualByComparingTo("25000");
        // 1.2 kg to Hồ Chí Minh: 40.000 + 2 x 5.000
        assertThat(policy.quote(vnd(200_000), "79", 1200).fee()).isEqualByComparingTo("50000");
    }

    @Test
    void freeFrom499Thousand() {
        ShippingQuote quote = policy.quote(vnd(499_000), "79", 3000);
        assertThat(quote.free()).isTrue();
        assertThat(quote.fee()).isEqualByComparingTo("0");
        assertThat(policy.quote(vnd(498_999), "79", 300).free()).isFalse();
    }
}
