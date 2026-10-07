package com.lovetee.couple.service;

import com.lovetee.config.ClockConfig;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/**
 * The single place that counts love days: days between the anniversary and today in Asia/Ho_Chi_Minh.
 * The anniversary itself is day 0, the next day is day 1. The frontend only shows the numbers computed here.
 */
@Component
public class LoveDayCalculator {

    private final Clock clock;

    public LoveDayCalculator(Clock clock) {
        this.clock = clock;
    }

    /** Today in the shop time zone, whatever the JVM default is. */
    public LocalDate today() {
        return LocalDate.now(clock.withZone(ClockConfig.SHOP_ZONE));
    }

    public long loveDays(LocalDate anniversaryDate) {
        if (anniversaryDate == null) {
            return 0;
        }
        return Math.max(0, ChronoUnit.DAYS.between(anniversaryDate, today()));
    }
}
