package com.lovetee.shipping;

import java.util.Optional;

/**
 * A map service used to turn an address into coordinates and two coordinates into a driving route. Implementations never
 * throw to the caller: a missing answer is an empty Optional, so an order is never blocked by the map service.
 */
public interface MapProvider {

    /** goong | osrm (written on the invoice as the source of the distance). */
    String name();

    Optional<GeoPoint> geocode(String address);

    Optional<DeliveryRoute> route(GeoPoint from, GeoPoint to);
}
