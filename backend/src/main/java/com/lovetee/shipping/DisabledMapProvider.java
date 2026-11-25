package com.lovetee.shipping;

import java.util.Optional;

/** No map service (offline / no API key): the shipping fee stays the province zone estimate. */
public final class DisabledMapProvider implements MapProvider {

    public static final DisabledMapProvider INSTANCE = new DisabledMapProvider();

    private DisabledMapProvider() {
    }

    @Override
    public String name() {
        return DeliveryRoute.ESTIMATE;
    }

    @Override
    public Optional<GeoPoint> geocode(String address) {
        return Optional.empty();
    }

    @Override
    public Optional<DeliveryRoute> route(GeoPoint from, GeoPoint to) {
        return Optional.empty();
    }
}
