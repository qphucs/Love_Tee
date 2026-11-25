package com.lovetee.shipping;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

/** Parses the Nominatim geocoding and OSRM routing responses, without calling either service. */
class OsrmMapProviderTest {

    private static final String USER_AGENT = "LoveTee/1.0 (test)";

    private MockRestServiceServer nominatimServer;
    private MockRestServiceServer osrmServer;
    private OsrmMapProvider provider;

    @BeforeEach
    void setUp() {
        RestClient.Builder nominatimBuilder = RestClient.builder().baseUrl("https://nominatim.test");
        RestClient.Builder osrmBuilder = RestClient.builder().baseUrl("https://osrm.test");
        nominatimServer = MockRestServiceServer.bindTo(nominatimBuilder).build();
        osrmServer = MockRestServiceServer.bindTo(osrmBuilder).build();
        provider = new OsrmMapProvider(nominatimBuilder.build(), osrmBuilder.build(), USER_AGENT);
    }

    @Test
    void geocodeReadsTheFirstNominatimResultAndSendsAUserAgent() {
        nominatimServer.expect(requestTo(containsString("/search?")))
                .andExpect(header(HttpHeaders.USER_AGENT, USER_AGENT))
                .andRespond(withSuccess("""
                        [{"lat":"10.7626","lon":"106.6821","display_name":"Quận 1, TP Hồ Chí Minh"}]
                        """, MediaType.APPLICATION_JSON));

        Optional<GeoPoint> point = provider.geocode("Phường Bến Thành, Thành phố Hồ Chí Minh, Việt Nam");

        assertThat(point).contains(new GeoPoint(10.7626, 106.6821));
        nominatimServer.verify();
    }

    @Test
    void routeReadsTheFirstOsrmRoute() {
        osrmServer.expect(requestTo(containsString("/route/v1/driving/105.8542,21.0285;106.6821,10.7626")))
                .andRespond(withSuccess("""
                        {"code":"Ok","routes":[{"distance":12345.4,"duration":1800.2}]}
                        """, MediaType.APPLICATION_JSON));

        Optional<DeliveryRoute> route = provider.route(new GeoPoint(21.0285, 105.8542), new GeoPoint(10.7626, 106.6821));

        assertThat(route).contains(new DeliveryRoute(12_345, 1_800, DeliveryRoute.OSRM));
        osrmServer.verify();
    }

    @Test
    void failuresGiveAnEmptyAnswer() {
        nominatimServer.expect(requestTo(containsString("/search?"))).andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));
        nominatimServer.expect(requestTo(containsString("/search?"))).andRespond(withServerError());
        osrmServer.expect(requestTo(containsString("/route/v1/driving/")))
                .andRespond(withSuccess("{\"code\":\"NoRoute\",\"routes\":[]}", MediaType.APPLICATION_JSON));

        assertThat(provider.geocode("không có địa chỉ này")).isEmpty();
        assertThat(provider.geocode("Hà Nội")).isEmpty();
        assertThat(provider.route(new GeoPoint(21.0285, 105.8542), new GeoPoint(10.7626, 106.6821))).isEmpty();
        nominatimServer.verify();
        osrmServer.verify();
    }
}
