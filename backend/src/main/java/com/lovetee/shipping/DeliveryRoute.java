package com.lovetee.shipping;

/**
 * Driving route from the shop to the receiver, as returned by a map provider (or the offline estimate when no provider
 * answers). The source is written on the invoice so an old fee can always be explained.
 */
public record DeliveryRoute(int distanceMeters, int durationSeconds, String source) {

    public static final String GOONG = "goong";
    public static final String OSRM = "osrm";
    /** No map provider answered: the fee falls back to the province zone estimate. */
    public static final String ESTIMATE = "estimate";

    public DeliveryRoute {
        distanceMeters = Math.max(distanceMeters, 0);
        durationSeconds = Math.max(durationSeconds, 0);
    }
}
