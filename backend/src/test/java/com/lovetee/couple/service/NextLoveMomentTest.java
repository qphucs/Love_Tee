package com.lovetee.couple.service;

import com.lovetee.couple.entity.Milestone;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** The next moment to congratulate a couple on: a Love Milestone, or a whole year together when it comes first. */
class NextLoveMomentTest {

    private static final List<Milestone> MILESTONES = List.of(milestone("100 ngày yêu", 100), milestone("200 ngày bên nhau", 200),
            milestone("500 ngày", 500));

    private static Milestone milestone(String name, int days) {
        Milestone milestone = new Milestone();
        milestone.setMilestoneName(name);
        milestone.setRequiredDays(days);
        return milestone;
    }

    @Test
    void theNextMilestoneNotReachedYet() {
        LocalDateTime paired = LocalDateTime.of(2026, 7, 3, 0, 16);
        NextLoveMoment next = NextLoveMoment.of(paired, 120, LocalDate.of(2026, 10, 31), MILESTONES);
        assertThat(next).isEqualTo(new NextLoveMoment("200 ngày bên nhau", 200, 80));
    }

    @Test
    void aWholeYearComesFirst() {
        // 300 days together: 1 year (day 365) comes before the 500 days milestone
        LocalDateTime paired = LocalDateTime.of(2026, 1, 4, 10, 0);
        NextLoveMoment next = NextLoveMoment.of(paired, 300, LocalDate.of(2026, 10, 31), MILESTONES);
        assertThat(next.name()).isEqualTo("Tròn 1 năm yêu");
        assertThat(next.days()).isEqualTo(365);
        assertThat(next.daysLeft()).isEqualTo(65);
    }

    @Test
    void afterTheLastMilestoneTheNextYearCounts() {
        // together since 25/01/2024 (1010 days on 31/10/2026): 3 years on 25/01/2027 = day 1096
        LocalDateTime paired = LocalDateTime.of(2024, 1, 25, 0, 16);
        NextLoveMoment next = NextLoveMoment.of(paired, 1010, LocalDate.of(2026, 10, 31), MILESTONES);
        assertThat(next).isEqualTo(new NextLoveMoment("Tròn 3 năm yêu", 1096, 86));
    }
}
