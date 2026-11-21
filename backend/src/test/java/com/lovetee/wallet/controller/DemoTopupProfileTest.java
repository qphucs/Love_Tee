package com.lovetee.wallet.controller;

import com.lovetee.common.util.SecurityUtils;
import com.lovetee.wallet.service.DemoTopupSimulator;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

/** "Giả lập đã chuyển khoản" must not exist at all in the prod profile (no controller, no simulator, no route). */
class DemoTopupProfileTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withBean(DemoTopupSimulator.class, () -> mock(DemoTopupSimulator.class))
            .withBean(SecurityUtils.class, () -> mock(SecurityUtils.class))
            .withUserConfiguration(DemoTopupController.class);

    @Test
    void theSimulateEndpointIsAbsentInProd() {
        runner.withPropertyValues("spring.profiles.active=prod")
                .run(context -> assertThat(context).doesNotHaveBean(DemoTopupController.class));
    }

    @Test
    void theSimulateEndpointExistsOutsideProd() {
        runner.withPropertyValues("spring.profiles.active=dev")
                .run(context -> assertThat(context).hasSingleBean(DemoTopupController.class));
    }

    @Test
    void theSimulatorItselfIsDeclaredOutsideProdOnly() {
        org.springframework.context.annotation.Profile profile =
                DemoTopupSimulator.class.getAnnotation(org.springframework.context.annotation.Profile.class);
        assertThat(profile).isNotNull();
        assertThat(profile.value()).containsExactly("!prod");
    }
}
