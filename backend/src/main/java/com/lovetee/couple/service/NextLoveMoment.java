package com.lovetee.couple.service;

import com.lovetee.couple.entity.Milestone;

import java.time.LocalDate;
import java.time.Period;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * The next moment the shop can congratulate a couple on: the next active Love Milestone not reached yet, or the next
 * whole year together ("Tròn 3 năm yêu") when it comes first or when every milestone is behind them.
 * days = the love day of that moment; daysLeft = days - loveDays (0 = today).
 */
public record NextLoveMoment(String name, int days, long daysLeft) {

    /** milestones: active ones, by required days ascending. */
    public static NextLoveMoment of(LocalDate anniversaryDate, long loveDays, LocalDate today, List<Milestone> milestones) {
        Milestone next = milestones.stream()
                .filter(milestone -> milestone.getRequiredDays() != null && milestone.getRequiredDays() > loveDays)
                .findFirst().orElse(null);
        int years = Period.between(anniversaryDate, today).getYears() + 1;
        int yearDay = (int) ChronoUnit.DAYS.between(anniversaryDate, anniversaryDate.plusYears(years));
        if (next == null || yearDay < next.getRequiredDays()) {
            return new NextLoveMoment("Tròn " + years + " năm yêu", yearDay, yearDay - loveDays);
        }
        return new NextLoveMoment(next.getMilestoneName(), next.getRequiredDays(), next.getRequiredDays() - loveDays);
    }
}
