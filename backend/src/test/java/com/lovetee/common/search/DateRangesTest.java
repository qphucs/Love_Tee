package com.lovetee.common.search;

import com.lovetee.common.exception.BadRequestException;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Both ends of the "từ ngày – đến ngày" filter are whole days, both included. */
class DateRangesTest {

    @Test
    void startOfIsTheFirstSecondOfTheDayAndEndExclusiveIsTheNextDay() {
        LocalDate day = LocalDate.of(2026, 1, 31);
        assertThat(DateRanges.startOf(day)).isEqualTo(LocalDateTime.of(2026, 1, 31, 0, 0));
        assertThat(DateRanges.endExclusiveOf(day)).isEqualTo(LocalDateTime.of(2026, 2, 1, 0, 0));
    }

    @Test
    void openEndsUseTheSentinelBounds() {
        assertThat(DateRanges.startOf(null)).isEqualTo(DateRanges.OPEN_START);
        assertThat(DateRanges.endExclusiveOf(null)).isEqualTo(DateRanges.OPEN_END);
    }

    @Test
    void fromAfterToIsRefusedWithBadRequest() {
        assertThatThrownBy(() -> DateRanges.requireOrdered(LocalDate.of(2026, 2, 1), LocalDate.of(2026, 1, 31)))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void sameDayAndOpenEndsAreAccepted() {
        DateRanges.requireOrdered(LocalDate.of(2026, 1, 1), LocalDate.of(2026, 1, 1));
        DateRanges.requireOrdered(null, LocalDate.of(2026, 1, 1));
        DateRanges.requireOrdered(LocalDate.of(2026, 1, 1), null);
        DateRanges.requireOrdered(null, null);
    }
}
