package com.lovetee.couple.service;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class LoveDayCalculatorTest {

    /** Clock in UTC on purpose: the calculator must still work in Asia/Ho_Chi_Minh (UTC+7). */
    private static LoveDayCalculator at(String utcInstant) {
        return new LoveDayCalculator(Clock.fixed(Instant.parse(utcInstant), ZoneOffset.UTC));
    }

    @Test
    void nowIsVietnamTimeToTheSecond() {
        // 13:15:30.700 UTC = 20:15:30 in Vietnam
        assertThat(at("2026-10-07T13:15:30.700Z").now()).isEqualTo(LocalDateTime.of(2026, 10, 7, 20, 15, 30));
    }

    @Test
    void loveDaysFollowTheSelectedCalendarDate() {
        LocalDate anniversaryDate = LocalDate.of(2026, 10, 7);
        assertThat(LoveDayCalculator.loveDays(anniversaryDate, LocalDateTime.of(2026, 10, 7, 20, 15, 30))).isZero();
        assertThat(LoveDayCalculator.loveDays(anniversaryDate, LocalDateTime.of(2026, 10, 8, 0, 0, 0))).isEqualTo(1);
        assertThat(LoveDayCalculator.loveDays(anniversaryDate, LocalDateTime.of(2026, 10, 8, 20, 15, 30))).isEqualTo(1);
    }

    @Test
    void longCouplesAndLeapYears() {
        LocalDate anniversaryDate = LocalDate.of(2023, 1, 1);
        // 2023-01-01 -> 2026-10-08: 365 + 366 + 365 + 280 days
        assertThat(at("2026-10-08T13:15:30Z").loveDays(anniversaryDate)).isEqualTo(1376);
        assertThat(at("2026-10-07T16:59:59Z").loveDays(anniversaryDate)).isEqualTo(1375);
    }

    @Test
    void milestoneIsReachedExactlyRequiredDaysAfterPairing() {
        LocalDate anniversaryDate = LocalDate.of(2023, 1, 1);
        assertThat(LoveDayCalculator.reachedAt(anniversaryDate, 365)).isEqualTo(LocalDateTime.of(2024, 1, 1, 0, 0));
        assertThat(LoveDayCalculator.loveDays(anniversaryDate, LoveDayCalculator.reachedAt(anniversaryDate, 1000))).isEqualTo(1000);
    }

    @Test
    void futureOrMissingPairingCountsAsZero() {
        LoveDayCalculator calculator = at("2026-10-07T05:00:00Z");
        assertThat(calculator.loveDays(LocalDate.of(2026, 12, 24))).isZero();
        assertThat(calculator.loveDays(null)).isZero();
    }
}
