package com.lovetee.shipping;

import com.lovetee.customer.entity.CustomerAddress;
import com.lovetee.shop.StoreSettingsService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.Locale;
import java.util.Optional;

/**
 * Distance from the shop to a delivery address, measured by the configured map service (see {@link MapProvider}).
 *
 * <p>Nothing here ever throws: when the provider has no answer (no key, offline, timeout, address not found) the caller
 * gets an empty Optional and the shipping fee falls back to the province zone estimate, so checkout keeps working.
 * Geocoding results and routes are cached for a few minutes (lovetee.shipping.cache-ttl-seconds) to keep the checkout
 * preview fast and to respect the free map services' usage limits.</p>
 */
@Slf4j
@Service
public class DeliveryDistanceService {

    private static final int CACHE_ENTRIES = 500;

    private final MapProvider mapProvider;
    private final ShippingProperties properties;
    private final StoreSettingsService storeSettingsService;
    private final TtlCache<String, GeoPoint> geocodeCache;
    private final TtlCache<String, DeliveryRoute> routeCache;

    public DeliveryDistanceService(MapProvider mapProvider, ShippingProperties properties,
                                   StoreSettingsService storeSettingsService) {
        this.mapProvider = mapProvider;
        this.properties = properties;
        this.storeSettingsService = storeSettingsService;
        long ttl = Math.max(properties.getCacheTtlSeconds(), 0) * 1_000L;
        this.geocodeCache = new TtlCache<>(ttl, CACHE_ENTRIES);
        this.routeCache = new TtlCache<>(ttl, CACHE_ENTRIES);
    }

    /** Route to an address of the customer's book ("12 Nguyễn Trãi, Phường Bến Thành, Thành phố Hồ Chí Minh"). */
    public Optional<DeliveryRoute> routeTo(CustomerAddress address) {
        return address == null ? Optional.empty() : routeTo(address.fullAddress());
    }

    /** Route to a free-text address (an order typed without saving it in the address book). */
    public Optional<DeliveryRoute> routeTo(String destinationAddress) {
        if (destinationAddress == null || destinationAddress.isBlank()) {
            return Optional.empty();
        }
        try {
            GeoPoint origin = shopOrigin();
            GeoPoint destination = geocode(withCountry(destinationAddress));
            if (origin == null || destination == null) {
                return Optional.empty();
            }
            DeliveryRoute route = route(origin, destination);
            return Optional.ofNullable(route);
        } catch (RuntimeException ex) {
            log.debug("Delivery distance unavailable: {}", ex.toString());
            return Optional.empty();
        }
    }

    public String providerName() {
        return mapProvider.name();
    }

    private GeoPoint shopOrigin() {
        GeoPoint configured = properties.shopPoint();
        if (configured != null) {
            return configured;
        }
        String address = storeSettingsService.info().address();
        if (address == null || address.isBlank()) {
            return null;
        }
        return geocode(withCountry(address));
    }

    private GeoPoint geocode(String address) {
        return geocodeCache.get(normalize(address), ignored -> mapProvider.geocode(address).orElse(null));
    }

    private DeliveryRoute route(GeoPoint from, GeoPoint to) {
        return routeCache.get(routeKey(from, to), ignored -> mapProvider.route(from, to).orElse(null));
    }

    private static String withCountry(String address) {
        String trimmed = address.trim();
        return trimmed.toLowerCase(Locale.ROOT).contains("việt nam") || trimmed.toLowerCase(Locale.ROOT).contains("viet nam")
                ? trimmed : trimmed + ", Việt Nam";
    }

    private static String normalize(String address) {
        return address.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    private static String routeKey(GeoPoint from, GeoPoint to) {
        return String.format(Locale.ROOT, "%.4f,%.4f;%.4f,%.4f",
                from.latitude(), from.longitude(), to.latitude(), to.longitude());
    }
}
