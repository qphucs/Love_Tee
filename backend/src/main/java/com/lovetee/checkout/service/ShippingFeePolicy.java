package com.lovetee.checkout.service;

import com.lovetee.shipping.DeliveryRoute;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Map;

/**
 * Online shipping fee, shared by the checkout preview and the invoice creation:
 * <ul>
 *   <li>base fee by the driving distance from the shop to the receiver (measured by the map service, see
 *       {@code com.lovetee.shipping}): up to 5 km 20.000 ₫, up to 20 km 30.000 ₫, up to 50 km 40.000 ₫, up to 150 km
 *       50.000 ₫, above that 50.000 ₫ + 5.000 ₫ per started 50 km, capped at 200.000 ₫;</li>
 *   <li>when the map service cannot answer: the province zone estimate — same province 20.000 ₫, same region
 *       (Bắc / Trung / Nam) 30.000 ₫, another region 40.000 ₫, no address chosen yet 30.000 ₫;</li>
 *   <li>weight: the first 500 g are included, then 5.000 ₫ per started 500 g;</li>
 *   <li>free when the goods subtotal reaches 499.000 ₫.</li>
 * </ul>
 * The shop's province is lovetee.shipping.shop-province-code (default 01 = Hà Nội).
 */
@Component
public class ShippingFeePolicy {

    public enum Zone {
        SAME_PROVINCE("Nội tỉnh", 20_000), SAME_REGION("Nội miền", 30_000), OTHER_REGION("Liên miền", 40_000),
        UNKNOWN("Tạm tính (chưa chọn địa chỉ)", 30_000);

        private final String label;
        private final long baseFee;

        Zone(String label, long baseFee) {
            this.label = label;
            this.baseFee = baseFee;
        }

        public String getLabel() {
            return label;
        }
    }

    /**
     * The fee and how it was computed (shown at checkout: "Liên miền · 1,2 kg" or "Cách 12,3 km · 1,2 kg").
     * distanceMeters / durationSeconds / source are null (or "estimate") when the map service gave no route.
     */
    public record ShippingQuote(BigDecimal fee, Zone zone, int weightGrams, boolean free,
                                Integer distanceMeters, Integer durationSeconds, String source) {

        public ShippingQuote(BigDecimal fee, Zone zone, int weightGrams, boolean free) {
            this(fee, zone, weightGrams, free, null, null, DeliveryRoute.ESTIMATE);
        }

        /** True when the fee comes from a measured route, not from the province zone. */
        public boolean hasDistance() {
            return distanceMeters != null;
        }
    }

    static final int INCLUDED_GRAMS = 500;
    static final long FEE_PER_STEP = 5_000;

    static final int METERS_UNDER_5_KM = 5_000;
    static final int METERS_UNDER_20_KM = 20_000;
    static final int METERS_UNDER_50_KM = 50_000;
    static final int METERS_UNDER_150_KM = 150_000;
    static final long FEE_UNDER_5_KM = 20_000;
    static final long FEE_UNDER_20_KM = 30_000;
    static final long FEE_UNDER_50_KM = 40_000;
    static final long FEE_UNDER_150_KM = 50_000;
    static final long FEE_PER_50_KM_ABOVE = 5_000;
    static final long MAX_DISTANCE_FEE = 200_000;

    private static final String NORTH = "north";
    private static final String CENTRAL = "central";
    private static final String SOUTH = "south";

    /** Region of each province code (2025 list; the Central Highlands go with the Centre, as carriers do). */
    private static final Map<String, String> REGIONS = Map.ofEntries(
            Map.entry("01", NORTH), Map.entry("04", NORTH), Map.entry("08", NORTH), Map.entry("11", NORTH),
            Map.entry("12", NORTH), Map.entry("14", NORTH), Map.entry("15", NORTH), Map.entry("19", NORTH),
            Map.entry("20", NORTH), Map.entry("22", NORTH), Map.entry("24", NORTH), Map.entry("25", NORTH),
            Map.entry("31", NORTH), Map.entry("33", NORTH), Map.entry("37", NORTH),
            Map.entry("38", CENTRAL), Map.entry("40", CENTRAL), Map.entry("42", CENTRAL), Map.entry("44", CENTRAL),
            Map.entry("46", CENTRAL), Map.entry("48", CENTRAL), Map.entry("51", CENTRAL), Map.entry("52", CENTRAL),
            Map.entry("56", CENTRAL), Map.entry("66", CENTRAL), Map.entry("68", CENTRAL),
            Map.entry("75", SOUTH), Map.entry("79", SOUTH), Map.entry("80", SOUTH), Map.entry("82", SOUTH),
            Map.entry("86", SOUTH), Map.entry("91", SOUTH), Map.entry("92", SOUTH), Map.entry("96", SOUTH));

    private final String shopProvinceCode;
    private final BigDecimal freeThreshold;

    public ShippingFeePolicy(
            @Value("${lovetee.shipping.shop-province-code:01}") String shopProvinceCode,
            @Value("${lovetee.custom.shipping.free-threshold:499000}") BigDecimal freeThreshold) {
        this.shopProvinceCode = shopProvinceCode;
        this.freeThreshold = freeThreshold;
    }

    /** Fee of an order of goodsSubtotal, weightGrams, delivered to provinceCode (null = not chosen yet). */
    public ShippingQuote quote(BigDecimal goodsSubtotal, String provinceCode, int weightGrams) {
        return quote(goodsSubtotal, provinceCode, weightGrams, null);
    }

    /**
     * Fee of an order delivered to provinceCode (zone fallback) at the measured driving distance route (null = the map
     * service gave no route, so the province zone applies).
     */
    public ShippingQuote quote(BigDecimal goodsSubtotal, String provinceCode, int weightGrams, DeliveryRoute route) {
        Zone zone = zoneOf(provinceCode);
        boolean free = goodsSubtotal != null && goodsSubtotal.signum() > 0 && goodsSubtotal.compareTo(freeThreshold) >= 0;
        Integer distance = route == null ? null : route.distanceMeters();
        Integer duration = route == null ? null : route.durationSeconds();
        String source = route == null ? DeliveryRoute.ESTIMATE : route.source();
        if (free) {
            return new ShippingQuote(BigDecimal.ZERO, zone, weightGrams, true, distance, duration, source);
        }
        long baseFee = route == null ? zone.baseFee : distanceFee(route.distanceMeters());
        long extraSteps = weightGrams <= INCLUDED_GRAMS ? 0 : (weightGrams - INCLUDED_GRAMS + 499) / 500;
        return new ShippingQuote(BigDecimal.valueOf(baseFee + extraSteps * FEE_PER_STEP), zone, weightGrams, false,
                distance, duration, source);
    }

    /** Estimate without address nor weight (voucher list before checkout). */
    public BigDecimal calculate(BigDecimal goodsSubtotal) {
        return quote(goodsSubtotal, null, 0).fee();
    }

    /** Base fee of a measured route: 20.000 ₫ up to 5 km, then the table in the class comment, capped at 200.000 ₫. */
    public static long distanceFee(int distanceMeters) {
        if (distanceMeters <= METERS_UNDER_5_KM) {
            return FEE_UNDER_5_KM;
        }
        if (distanceMeters <= METERS_UNDER_20_KM) {
            return FEE_UNDER_20_KM;
        }
        if (distanceMeters <= METERS_UNDER_50_KM) {
            return FEE_UNDER_50_KM;
        }
        if (distanceMeters <= METERS_UNDER_150_KM) {
            return FEE_UNDER_150_KM;
        }
        long steps = (distanceMeters - METERS_UNDER_150_KM + 49_999) / 50_000;
        return Math.min(FEE_UNDER_150_KM + steps * FEE_PER_50_KM_ABOVE, MAX_DISTANCE_FEE);
    }

    Zone zoneOf(String provinceCode) {
        if (provinceCode == null || !REGIONS.containsKey(provinceCode.trim())) {
            return Zone.UNKNOWN;
        }
        String code = provinceCode.trim();
        if (code.equals(shopProvinceCode)) {
            return Zone.SAME_PROVINCE;
        }
        return REGIONS.get(code).equals(REGIONS.get(shopProvinceCode)) ? Zone.SAME_REGION : Zone.OTHER_REGION;
    }
}
