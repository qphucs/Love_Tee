package com.lovetee.shipping;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.client.RestClient;

import java.util.Optional;

/**
 * Goong Maps (rsapi.goong.io), the Vietnamese map service: Geocode turns the receiver address into coordinates and
 * DistanceMatrix gives the driving distance and duration from the shop. Only used when lovetee.shipping.goong.api-key
 * is set; an error or a missing result is an empty Optional (the zone estimate then applies).
 */
@Slf4j
public class GoongMapProvider implements MapProvider {

    private final RestClient client;
    private final String apiKey;

    public GoongMapProvider(RestClient client, String apiKey) {
        this.client = client;
        this.apiKey = apiKey;
    }

    @Override
    public String name() {
        return DeliveryRoute.GOONG;
    }

    @Override
    public Optional<GeoPoint> geocode(String address) {
        if (address == null || address.isBlank()) {
            return Optional.empty();
        }
        try {
            JsonNode body = client.get()
                    .uri(uri -> uri.path("/Geocode")
                            .queryParam("address", address)
                            .queryParam("api_key", apiKey)
                            .build())
                    .retrieve()
                    .body(JsonNode.class);
            JsonNode location = body == null ? null : body.path("results").path(0).path("geometry").path("location");
            if (location == null || !location.hasNonNull("lat") || !location.hasNonNull("lng")) {
                return Optional.empty();
            }
            GeoPoint point = new GeoPoint(location.path("lat").asDouble(), location.path("lng").asDouble());
            return point.isUsable() ? Optional.of(point) : Optional.empty();
        } catch (RuntimeException ex) {
            log.debug("Goong geocoding failed: {}", ex.toString());
            return Optional.empty();
        }
    }

    @Override
    public Optional<DeliveryRoute> route(GeoPoint from, GeoPoint to) {
        try {
            JsonNode body = client.get()
                    .uri(uri -> uri.path("/DistanceMatrix")
                            .queryParam("origins", coordinates(from))
                            .queryParam("destinations", coordinates(to))
                            .queryParam("vehicle", "car")
                            .queryParam("api_key", apiKey)
                            .build())
                    .retrieve()
                    .body(JsonNode.class);
            JsonNode element = body == null ? null : body.path("rows").path(0).path("elements").path(0);
            if (element == null || !element.path("distance").hasNonNull("value")) {
                return Optional.empty();
            }
            int distance = element.path("distance").path("value").asInt(-1);
            if (distance < 0) {
                return Optional.empty();
            }
            int duration = element.path("duration").path("value").asInt(0);
            return Optional.of(new DeliveryRoute(distance, duration, name()));
        } catch (RuntimeException ex) {
            log.debug("Goong distance failed: {}", ex.toString());
            return Optional.empty();
        }
    }

    private static String coordinates(GeoPoint point) {
        return point.latitude() + "," + point.longitude();
    }
}
