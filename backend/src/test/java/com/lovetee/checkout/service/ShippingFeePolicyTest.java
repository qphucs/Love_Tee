package com.lovetee.checkout.service;

import com.lovetee.checkout.service.ShippingFeePolicy.ShippingQuote;
import com.lovetee.checkout.service.ShippingFeePolicy.Zone;
import com.lovetee.shipping.DeliveryRoute;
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

    @Test
    void theBaseFeeComesFromTheMeasuredDistance() {
        assertThat(ShippingFeePolicy.distanceFee(0)).isEqualTo(20_000);
        assertThat(ShippingFeePolicy.distanceFee(5_000)).isEqualTo(20_000);
        assertThat(ShippingFeePolicy.distanceFee(5_001)).isEqualTo(30_000);
        assertThat(ShippingFeePolicy.distanceFee(20_000)).isEqualTo(30_000);
        assertThat(ShippingFeePolicy.distanceFee(50_000)).isEqualTo(40_000);
        assertThat(ShippingFeePolicy.distanceFee(150_000)).isEqualTo(50_000);
    }

    @Test
    void above150KmAddsFiveThousandPerStarted50KmCappedAt200Thousand() {
        assertThat(ShippingFeePolicy.distanceFee(150_001)).isEqualTo(55_000);
        assertThat(ShippingFeePolicy.distanceFee(200_000)).isEqualTo(55_000);
        assertThat(ShippingFeePolicy.distanceFee(200_001)).isEqualTo(60_000);
        assertThat(ShippingFeePolicy.distanceFee(2_000_000)).isEqualTo(200_000);
    }

    @Test
    void aRouteOverridesTheZoneFeeAndKeepsTheWeightSurcharge() {
        // a 12 km route inside Hồ Chí Minh: 30.000 ₫ instead of the 40.000 ₫ zone fee; 1,2 kg adds 10.000 ₫
        DeliveryRoute route = new DeliveryRoute(12_000, 1_800, DeliveryRoute.GOONG);
        ShippingQuote quote = policy.quote(vnd(200_000), "79", 1_200, route);
        assertThat(quote.fee()).isEqualByComparingTo("40000");
        assertThat(quote.zone()).isEqualTo(Zone.OTHER_REGION);
        assertThat(quote.distanceMeters()).isEqualTo(12_000);
        assertThat(quote.durationSeconds()).isEqualTo(1_800);
        assertThat(quote.source()).isEqualTo(DeliveryRoute.GOONG);
        assertThat(quote.hasDistance()).isTrue();
    }

    @Test
    void noRouteKeepsTheOldZoneEstimate() {
        ShippingQuote quote = policy.quote(vnd(200_000), "79", 1_200);
        assertThat(quote.fee()).isEqualByComparingTo("50000"); // 40.000 + 2 x 5.000
        assertThat(quote.distanceMeters()).isNull();
        assertThat(quote.source()).isEqualTo(DeliveryRoute.ESTIMATE);
        assertThat(quote.hasDistance()).isFalse();
    }

    @Test
    void freeShippingStillReportsTheMeasuredDistance() {
        ShippingQuote quote = policy.quote(vnd(499_000), "01", 300, new DeliveryRoute(4_000, 600, DeliveryRoute.OSRM));
        assertThat(quote.fee()).isEqualByComparingTo("0");
        assertThat(quote.distanceMeters()).isEqualTo(4_000);
        assertThat(quote.source()).isEqualTo(DeliveryRoute.OSRM);
    }
}
