package com.lovetee.shipping;

import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * Picks the map service from lovetee.shipping.provider:
 * <ul>
 *   <li>auto (default): Goong when lovetee.shipping.goong.api-key is set, otherwise OSRM + Nominatim (no key);</li>
 *   <li>goong / osrm: that service only;</li>
 *   <li>offline: no map call, the province zone estimate is used.</li>
 * </ul>
 * Every call has a short timeout so a slow map service can never hold the checkout for long.
 */
@Slf4j
@Configuration
public class ShippingConfig {

    @Bean
    public MapProvider mapProvider(ShippingProperties properties) {
        String provider = properties.resolvedProvider();
        int timeout = Math.max(properties.getTimeoutMs(), 200);
        if (ShippingProperties.GOONG.equals(provider)) {
            log.info("Delivery distance: Goong Maps");
            return new GoongMapProvider(client(properties.getGoong().getBaseUrl(), timeout),
                    properties.getGoong().getApiKey().trim());
        }
        if (ShippingProperties.OSRM.equals(provider)) {
            log.info("Delivery distance: OSRM + Nominatim (no API key)");
            return new OsrmMapProvider(
                    client(properties.getOsrm().getNominatimBaseUrl(), timeout),
                    client(properties.getOsrm().getBaseUrl(), timeout),
                    properties.getOsrm().getUserAgent());
        }
        log.info("Delivery distance: offline (province zone estimate)");
        return DisabledMapProvider.INSTANCE;
    }

    private static RestClient client(String baseUrl, int timeoutMs) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(timeoutMs);
        factory.setReadTimeout(timeoutMs);
        return RestClient.builder().baseUrl(baseUrl).requestFactory(factory).build();
    }
}
