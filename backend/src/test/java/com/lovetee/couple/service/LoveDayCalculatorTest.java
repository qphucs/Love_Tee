package com.lovetee.couple.service;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class LoveDayCalculatorTest {

    /** Clock in UTC on purpose: the calculator must still count days in Asia/Ho_Chi_Minh (UTC+7). */
    private static LoveDayCalculator at(String utcInstant) {
        return new LoveDayCalculator(Clock.fixed(Instant.parse(utcInstant), ZoneOffset.UTC));
    }

    @Test
    void theStartDayIsDayZeroAndTheNextDayIsDayOne() {
        LoveDayCalculator calculator = at("2026-10-07T05:00:00Z"); // 12:00 in Vietnam
        assertThat(calculator.loveDays(LocalDate.of(2026, 10, 7))).isZero();
        assertThat(calculator.loveDays(LocalDate.of(2026, 10, 6))).isEqualTo(1);
    }

    @Test
    void countsInVietnamTimeNotInUtc() {
        // 16:59:59 UTC = 23:59:59 on 7 Oct in Vietnam
        assertThat(at("2026-10-07T16:59:59Z").loveDays(LocalDate.of(2026, 10, 7))).isZero();
        // 17:00 UTC on 7 Oct = 00:00 on 8 Oct in Vietnam: a new love day although UTC is still the 7th
        LoveDayCalculator midnight = at("2026-10-07T17:00:00Z");
        assertThat(midnight.today()).isEqualTo(LocalDate.of(2026, 10, 8));
        assertThat(midnight.loveDays(LocalDate.of(2026, 10, 7))).isEqualTo(1);
    }

    @Test
    void longCouplesAndLeapYears() {
        // 2023-01-01 -> 2026-10-07: 365 + 366 + 365 + 279 days
        assertThat(at("2026-10-07T05:00:00Z").loveDays(LocalDate.of(2023, 1, 1))).isEqualTo(1375);
    }

    @Test
    void futureOrMissingDatesCountAsZero() {
        LoveDayCalculator calculator = at("2026-10-07T05:00:00Z");
        assertThat(calculator.loveDays(LocalDate.of(2026, 12, 24))).isZero();
        assertThat(calculator.loveDays(null)).isZero();
    }
}
