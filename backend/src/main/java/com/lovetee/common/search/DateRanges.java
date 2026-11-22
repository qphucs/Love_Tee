package com.lovetee.common.search;

import com.lovetee.common.exception.BadRequestException;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Predicate;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * The one date-range filter ("Từ ngày – đến ngày") of every list. Both ends are whole days and both are included:
 * from = 2026-01-01 and to = 2026-01-31 keep everything from 00:00 of the first day up to the last second of the last day.
 * A missing end leaves that side open. from after to is refused (400) rather than silently returning nothing.
 */
public final class DateRanges {

    /** Bounds used by JPQL queries that always compare: an open end becomes a bound no record is outside of. */
    public static final LocalDateTime OPEN_START = LocalDateTime.of(1900, 1, 1, 0, 0);
    public static final LocalDateTime OPEN_END = LocalDateTime.of(9999, 12, 31, 0, 0);

    private DateRanges() {
    }

    /** Inclusive start of a day, or OPEN_START when the day is missing. */
    public static LocalDateTime startOf(LocalDate day) {
        return day == null ? OPEN_START : day.atStartOfDay();
    }

    /** Exclusive end: the day after, or OPEN_END when the day is missing. */
    public static LocalDateTime endExclusiveOf(LocalDate day) {
        return day == null ? OPEN_END : day.plusDays(1).atStartOfDay();
    }

    /** 400 when both ends are set and from is after to. */
    public static void requireOrdered(LocalDate from, LocalDate to) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new BadRequestException("Ngày bắt đầu không được sau ngày kết thúc");
        }
    }

    /**
     * The moment of a column (created_at, paid_at...) is inside the range; null when both ends are open, so the caller
     * can add it only when there is something to filter.
     */
    public static Predicate within(CriteriaBuilder cb, Expression<LocalDateTime> column, LocalDate from, LocalDate to) {
        requireOrdered(from, to);
        List<Predicate> predicates = new ArrayList<>();
        if (from != null) {
            predicates.add(cb.greaterThanOrEqualTo(column, from.atStartOfDay()));
        }
        if (to != null) {
            predicates.add(cb.lessThan(column, to.plusDays(1).atStartOfDay()));
        }
        return predicates.isEmpty() ? null : cb.and(predicates.toArray(Predicate[]::new));
    }

    /**
     * A period [start, end] overlaps the range: used for things that are valid for a time, such as a voucher
     * ("hiệu lực trong khoảng"). Null when both ends are open.
     */
    public static Predicate overlaps(CriteriaBuilder cb, Expression<LocalDateTime> start, Expression<LocalDateTime> end,
                                     LocalDate from, LocalDate to) {
        requireOrdered(from, to);
        List<Predicate> predicates = new ArrayList<>();
        if (from != null) {
            predicates.add(cb.greaterThanOrEqualTo(end, from.atStartOfDay()));
        }
        if (to != null) {
            predicates.add(cb.lessThan(start, to.plusDays(1).atStartOfDay()));
        }
        return predicates.isEmpty() ? null : cb.and(predicates.toArray(Predicate[]::new));
    }
}
