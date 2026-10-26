package com.lovetee.couple.service;

import com.lovetee.config.ClockConfig;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

/**
 * The single place that counts love days. A couple is together since paired_at (Vietnam time, to the second);
 * loveDays = whole days elapsed = floor(seconds since paired_at / 86400). Day 0 lasts the first 24 hours.
 * The frontend shows the same value with useLoveCounter(pairedAt, serverNow).
 */
@Component
public class LoveDayCalculator {

    private static final long SECONDS_PER_DAY = 86_400;

    private final Clock clock;

    public LoveDayCalculator(Clock clock) {
        this.clock = clock;
    }

    /** Now in Vietnam time, to the second (paired_at and invitation times are stored this way). */
    public LocalDateTime now() {
        return LocalDateTime.now(clock.withZone(ClockConfig.SHOP_ZONE)).truncatedTo(ChronoUnit.SECONDS);
    }

    public long loveDays(LocalDateTime pairedAt) {
        return loveDays(pairedAt, now());
    }

    public static long loveDays(LocalDateTime pairedAt, LocalDateTime at) {
        if (pairedAt == null || at == null || at.isBefore(pairedAt)) {
            return 0;
        }
        return Duration.between(pairedAt, at).getSeconds() / SECONDS_PER_DAY;
    }

    /** When a couple reaches requiredDays: exactly requiredDays x 24 hours after paired_at. */
    public static LocalDateTime reachedAt(LocalDateTime pairedAt, int requiredDays) {
        return pairedAt.plusDays(requiredDays);
    }
}
