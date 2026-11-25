package com.lovetee.shipping;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** Provider selection: a Goong key is optional, OSRM works without one, offline disables every map call. */
class ShippingPropertiesTest {

    @Test
    void autoUsesGoongOnlyWhenAKeyIsConfigured() {
        ShippingProperties properties = new ShippingProperties();
        assertThat(properties.resolvedProvider()).isEqualTo(ShippingProperties.OSRM);

        properties.getGoong().setApiKey("  my-key  ");
        assertThat(properties.resolvedProvider()).isEqualTo(ShippingProperties.GOONG);
    }

    @Test
    void explicitProvidersAndOffline() {
        ShippingProperties properties = new ShippingProperties();
        properties.setProvider("offline");
        assertThat(properties.resolvedProvider()).isEqualTo(ShippingProperties.OFFLINE);

        properties.setProvider("goong");
        assertThat(properties.resolvedProvider()).isEqualTo(ShippingProperties.OFFLINE); // no key

        properties.getGoong().setApiKey("key");
        assertThat(properties.resolvedProvider()).isEqualTo(ShippingProperties.GOONG);

        properties.setProvider("OSRM");
        assertThat(properties.resolvedProvider()).isEqualTo(ShippingProperties.OSRM);
    }

    @Test
    void theShopPointComesFromTheConfiguration() {
        ShippingProperties properties = new ShippingProperties();
        assertThat(properties.shopPoint()).isEqualTo(new GeoPoint(21.0285, 105.8542));

        properties.setShopLatitude(null);
        assertThat(properties.shopPoint()).isNull(); // the service then geocodes store_settings.address
    }
}
