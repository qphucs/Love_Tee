package com.lovetee.shipping;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.web.client.RestClient;

import java.util.Optional;

/**
 * Keyless map service: Nominatim (OpenStreetMap) turns the receiver address into coordinates and the OSRM demo server
 * gives the driving route. Used by provider auto when no Goong key is set. An error or a missing result is an empty
 * Optional (the zone estimate then applies).
 */
@Slf4j
public class OsrmMapProvider implements MapProvider {

    private final RestClient nominatim;
    private final RestClient osrm;
    private final String userAgent;

    public OsrmMapProvider(RestClient nominatim, RestClient osrm, String userAgent) {
        this.nominatim = nominatim;
        this.osrm = osrm;
        this.userAgent = userAgent;
    }

    @Override
    public String name() {
        return DeliveryRoute.OSRM;
    }

    @Override
    public Optional<GeoPoint> geocode(String address) {
        if (address == null || address.isBlank()) {
            return Optional.empty();
        }
        try {
            JsonNode body = nominatim.get()
                    .uri(uri -> uri.path("/search")
                            .queryParam("q", address)
                            .queryParam("format", "jsonv2")
                            .queryParam("limit", "1")
                            .queryParam("countrycodes", "vn")
                            .build())
                    .header(HttpHeaders.USER_AGENT, userAgent)
                    .retrieve()
                    .body(JsonNode.class);
            JsonNode first = body != null && body.isArray() && !body.isEmpty() ? body.path(0) : null;
            if (first == null || !first.hasNonNull("lat") || !first.hasNonNull("lon")) {
                return Optional.empty();
            }
            GeoPoint point = new GeoPoint(first.path("lat").asDouble(), first.path("lon").asDouble());
            return point.isUsable() ? Optional.of(point) : Optional.empty();
        } catch (RuntimeException ex) {
            log.debug("Nominatim geocoding failed: {}", ex.toString());
            return Optional.empty();
        }
    }

    @Override
    public Optional<DeliveryRoute> route(GeoPoint from, GeoPoint to) {
        try {
            JsonNode body = osrm.get()
                    .uri(uri -> uri.path("/route/v1/driving/{fromLon},{fromLat};{toLon},{toLat}")
                            .queryParam("overview", "false")
                            .build(from.longitude(), from.latitude(), to.longitude(), to.latitude()))
                    .retrieve()
                    .body(JsonNode.class);
            JsonNode route = body == null ? null : body.path("routes").path(0);
            if (route == null || !route.hasNonNull("distance")) {
                return Optional.empty();
            }
            int distance = (int) Math.round(route.path("distance").asDouble(-1));
            if (distance < 0) {
                return Optional.empty();
            }
            int duration = (int) Math.round(route.path("duration").asDouble(0));
            return Optional.of(new DeliveryRoute(distance, duration, name()));
        } catch (RuntimeException ex) {
            log.debug("OSRM routing failed: {}", ex.toString());
            return Optional.empty();
        }
    }
}
