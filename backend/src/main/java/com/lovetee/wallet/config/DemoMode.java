package com.lovetee.wallet.config;

import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

/**
 * Demo buttons of the wallet ("Giả lập đã chuyển khoản", "Giả lập xác minh thành công"): never in the prod profile;
 * the top-up one also needs app.payment.provider=demo.
 */
@Component
public class DemoMode {

    private final PaymentProperties properties;
    private final boolean prod;

    public DemoMode(PaymentProperties properties, Environment environment) {
        this.properties = properties;
        this.prod = environment.acceptsProfiles(Profiles.of("prod"));
    }

    public boolean topupSimulationAllowed() {
        return properties.isDemo() && !prod;
    }

    public boolean bankVerificationSimulationAllowed() {
        return !prod;
    }
}
