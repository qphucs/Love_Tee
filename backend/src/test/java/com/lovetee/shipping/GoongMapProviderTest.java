package com.lovetee.shipping;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

/** Parses the two Goong responses used by the shipping feature, without calling Goong. */
class GoongMapProviderTest {

    private MockRestServiceServer server;
    private GoongMapProvider provider;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://goong.test");
        server = MockRestServiceServer.bindTo(builder).build();
        provider = new GoongMapProvider(builder.build(), "secret-key");
    }

    @Test
    void geocodeReadsTheFirstLocation() {
        server.expect(requestTo(containsString("/Geocode?")))
                .andRespond(withSuccess("""
                        {"status":"OK","results":[{"geometry":{"location":{"lat":21.0285,"lng":105.8542}}}]}
                        """, MediaType.APPLICATION_JSON));

        Optional<GeoPoint> point = provider.geocode("Hà Nội, Việt Nam");

        assertThat(point).contains(new GeoPoint(21.0285, 105.8542));
        server.verify();
    }

    @Test
    void routeReadsDistanceAndDurationFromDistanceMatrix() {
        server.expect(requestTo(containsString("/DistanceMatrix?")))
                .andRespond(withSuccess("""
                        {"rows":[{"elements":[{"distance":{"value":12345,"text":"12.3 km"},
                        "duration":{"value":1800,"text":"30 mins"}}]}]}
                        """, MediaType.APPLICATION_JSON));

        Optional<DeliveryRoute> route = provider.route(new GeoPoint(21.0285, 105.8542), new GeoPoint(10.7626, 106.6821));

        assertThat(route).contains(new DeliveryRoute(12_345, 1_800, DeliveryRoute.GOONG));
        server.verify();
    }

    @Test
    void emptyResultsAndServerErrorsAreNotErrorsForCheckout() {
        server.expect(requestTo(containsString("/Geocode?")))
                .andRespond(withSuccess("{\"status\":\"ZERO_RESULTS\",\"results\":[]}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/Geocode?"))).andRespond(withServerError());
        server.expect(requestTo(containsString("/DistanceMatrix?")))
                .andRespond(withSuccess("{\"rows\":[{\"elements\":[]}]}", MediaType.APPLICATION_JSON));

        assertThat(provider.geocode("không có địa chỉ này")).isEmpty();
        assertThat(provider.geocode("Hà Nội")).isEmpty();
        assertThat(provider.route(new GeoPoint(21.0285, 105.8542), new GeoPoint(10.7626, 106.6821))).isEmpty();
        server.verify();
    }
}
