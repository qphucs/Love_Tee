package com.lovetee.shipping;

import com.lovetee.shop.StoreInfo;
import com.lovetee.shop.StoreSettingsService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Distance resolution: provider answer, fallback and caching. No HTTP, no database. */
class DeliveryDistanceServiceTest {

    private static final String ADDRESS = "12 Nguyễn Trãi, Phường Bến Thành, Thành phố Hồ Chí Minh";

    private final MapProvider provider = mock(MapProvider.class);
    private final StoreSettingsService storeSettings = mock(StoreSettingsService.class);
    private final ShippingProperties properties = new ShippingProperties();
    private DeliveryDistanceService service;

    @BeforeEach
    void setUp() {
        reset(provider, storeSettings);
        when(provider.name()).thenReturn(DeliveryRoute.OSRM);
        service = new DeliveryDistanceService(provider, properties, storeSettings);
    }

    @Test
    void geocodesTheReceiverAndRoutesFromTheConfiguredShop() {
        when(provider.geocode(anyString())).thenReturn(Optional.of(new GeoPoint(10.7626, 106.6821)));
        when(provider.route(any(), any())).thenReturn(Optional.of(new DeliveryRoute(12_345, 1_800, DeliveryRoute.OSRM)));

        DeliveryRoute route = service.routeTo(ADDRESS).orElseThrow();

        assertThat(route.distanceMeters()).isEqualTo(12_345);
        assertThat(route.durationSeconds()).isEqualTo(1_800);
        assertThat(route.source()).isEqualTo(DeliveryRoute.OSRM);
        verify(provider).route(new GeoPoint(21.0285, 105.8542), new GeoPoint(10.7626, 106.6821));
    }

    @Test
    void theSameAddressIsGeocodedAndRoutedOnlyOnceWhileTheCacheIsFresh() {
        when(provider.geocode(anyString())).thenReturn(Optional.of(new GeoPoint(10.7626, 106.6821)));
        when(provider.route(any(), any())).thenReturn(Optional.of(new DeliveryRoute(12_345, 1_800, DeliveryRoute.OSRM)));

        service.routeTo(ADDRESS);
        service.routeTo(ADDRESS + "  ");

        verify(provider, times(1)).geocode(anyString());
        verify(provider, times(1)).route(any(), any());
    }

    @Test
    void noGeocodeOrNoRouteMeansNoDistance() {
        assertThat(service.routeTo((String) null)).isEmpty();
        assertThat(service.routeTo(ADDRESS)).isEmpty(); // the provider returned no coordinates

        when(provider.geocode(anyString())).thenReturn(Optional.of(new GeoPoint(10.7626, 106.6821)));
        assertThat(service.routeTo(ADDRESS)).isEmpty(); // the provider returned no route
    }

    @Test
    void aProviderFailureNeverBlocksCheckout() {
        when(provider.geocode(anyString())).thenThrow(new IllegalStateException("map is down"));
        assertThat(service.routeTo(ADDRESS)).isEmpty();
    }

    @Test
    void geocodesTheStoreAddressWhenNoCoordinatesAreConfigured() {
        properties.setShopLatitude(null);
        properties.setShopLongitude(null);
        when(storeSettings.info()).thenReturn(new StoreInfo("LoveTee", null, null, "Hà Nội", null, null));
        when(provider.geocode(anyString())).thenAnswer(invocation -> {
            String address = invocation.getArgument(0);
            return Optional.of(address.contains("Hồ Chí Minh") ? new GeoPoint(10.7626, 106.6821) : new GeoPoint(21.0285, 105.8542));
        });
        when(provider.route(any(), any())).thenReturn(Optional.of(new DeliveryRoute(1_200_000, 54_000, DeliveryRoute.OSRM)));

        assertThat(service.routeTo(ADDRESS)).isPresent();
        verify(provider).geocode("Hà Nội, Việt Nam");
        verify(provider).geocode(ADDRESS + ", Việt Nam");
    }
}
