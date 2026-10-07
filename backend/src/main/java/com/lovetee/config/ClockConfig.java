package com.lovetee.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;
import java.time.ZoneId;

/** Shop clock (Asia/Ho_Chi_Minh). Injected where dates decide business rules so tests can fix "now". */
@Configuration
public class ClockConfig {

    public static final ZoneId SHOP_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Bean
    public Clock shopClock() {
        return Clock.system(SHOP_ZONE);
    }
}
