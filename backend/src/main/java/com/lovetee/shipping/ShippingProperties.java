package com.lovetee.shipping;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Map service used to measure the delivery distance (application.yml, prefix lovetee.shipping).
 *
 * <p>provider: auto (Goong when an API key is set, otherwise OSRM + Nominatim), goong, osrm or offline. Every provider is
 * optional: when it cannot answer, the shipping fee falls back to the province zone estimate, so checkout never fails
 * because of the map service.</p>
 */
@Getter
@Setter
@ConfigurationProperties(prefix = "lovetee.shipping")
public class ShippingProperties {

    public static final String AUTO = "auto";
    public static final String GOONG = "goong";
    public static final String OSRM = "osrm";
    public static final String OFFLINE = "offline";

    /** auto | goong | osrm | offline. */
    private String provider = AUTO;

    /** Connect / read timeout of one map call; the checkout waits at most this long for each call. */
    private int timeoutMs = 2_500;

    /** How long a geocoding result or a route is reused (seconds). */
    private int cacheTtlSeconds = 600;

    /** Province of the shop, used by the zone estimate (GSO code, 01 = Hà Nội). */
    private String shopProvinceCode = "01";

    /** Where the shop is: the start of every delivery route. Defaults to the centre of Hà Nội. */
    private Double shopLatitude = 21.0285;
    private Double shopLongitude = 105.8542;

    private Goong goong = new Goong();
    private Osrm osrm = new Osrm();

    @Getter
    @Setter
    public static class Goong {
        private String baseUrl = "https://rsapi.goong.io";
        /** Empty = Goong not used (provider auto then picks OSRM). */
        private String apiKey = "";
    }

    @Getter
    @Setter
    public static class Osrm {
        private String baseUrl = "https://router.project-osrm.org";
        private String nominatimBaseUrl = "https://nominatim.openstreetmap.org";
        /** Nominatim refuses clients without a User-Agent; override with your app name and contact. */
        private String userAgent = "LoveTee/1.0 (shipping distance)";
    }

    /** The provider actually used: auto resolves to goong when a key is set, otherwise osrm. */
    public String resolvedProvider() {
        String requested = provider == null ? AUTO : provider.trim().toLowerCase();
        if (GOONG.equals(requested)) {
            return hasText(goong.getApiKey()) ? GOONG : OFFLINE;
        }
        if (OSRM.equals(requested) || OFFLINE.equals(requested)) {
            return requested;
        }
        return hasText(goong.getApiKey()) ? GOONG : OSRM;
    }

    /** The shop point, or null when the config does not have both coordinates. */
    public GeoPoint shopPoint() {
        if (shopLatitude == null || shopLongitude == null) {
            return null;
        }
        GeoPoint point = new GeoPoint(shopLatitude, shopLongitude);
        return point.isUsable() ? point : null;
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
