package com.lovetee.shipping;

/** A point on the map (WGS84, what the map APIs return). */
public record GeoPoint(double latitude, double longitude) {

    public boolean isUsable() {
        return latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180
                && !(latitude == 0 && longitude == 0);
    }
}
