package com.lovetee.dashboard;

import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.dashboard.DashboardDtos.Overview;
import com.lovetee.dashboard.DashboardDtos.RevenuePoint;
import com.lovetee.dashboard.DashboardDtos.StatusCount;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

/** Revenue dashboard: periods, comparison with the period before, chart filled with 0, every order status listed. */
class DashboardServiceTest {

    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDate TODAY = LocalDate.of(2026, 10, 30);

    private DashboardQuery query;
    private DashboardService service;

    @BeforeEach
    void setUp() {
        query = mock(DashboardQuery.class);
        Clock clock = Clock.fixed(TODAY.atTime(15, 0).atZone(VN).toInstant(), VN);
        service = new DashboardService(query, clock);
    }

    private static LocalDateTime day(int year, int month, int day) {
        return LocalDate.of(year, month, day).atStartOfDay();
    }

    @Test
    void sevenDaysByDefaultTodayIncludedAndComparedWithTheSevenDaysBefore() {
        when(query.revenue(day(2026, 10, 24), day(2026, 10, 31))).thenReturn(BigDecimal.valueOf(930_000));
        when(query.revenue(day(2026, 10, 17), day(2026, 10, 24))).thenReturn(BigDecimal.valueOf(500_000));
        when(query.orders(day(2026, 10, 24), day(2026, 10, 31))).thenReturn(2L);

        Overview overview = service.overview(null);

        assertThat(overview.range()).isEqualTo("7d");
        assertThat(overview.from()).isEqualTo(LocalDate.of(2026, 10, 24));
        assertThat(overview.to()).isEqualTo(TODAY);
        assertThat(overview.kpis().revenue()).isEqualByComparingTo("930000");
        assertThat(overview.kpis().previousRevenue()).isEqualByComparingTo("500000");
        assertThat(overview.kpis().orders()).isEqualTo(2);
        verify(query).revenueByPeriod(day(2026, 10, 24), day(2026, 10, 31), false);
    }

    @Test
    void thirtyDaysComparesWithTheThirtyDaysBefore() {
        Overview overview = service.overview("30d");

        assertThat(overview.from()).isEqualTo(LocalDate.of(2026, 10, 1));
        assertThat(overview.revenue()).hasSize(30);
        verify(query).revenue(day(2026, 10, 1), day(2026, 10, 31));
        verify(query).revenue(day(2026, 9, 1), day(2026, 10, 1));
    }

    @Test
    void twelveMonthsStartsOnTheFirstOfTheMonthAndComparesWithTheTwelveMonthsBefore() {
        Overview overview = service.overview("12m");

        assertThat(overview.from()).isEqualTo(LocalDate.of(2025, 11, 1));
        assertThat(overview.revenue()).extracting(RevenuePoint::label)
                .hasSize(12).startsWith("11/2025").endsWith("10/2026");
        verify(query).revenue(day(2025, 11, 1), day(2026, 10, 31));
        verify(query).revenue(day(2024, 11, 1), day(2025, 11, 1));
        verify(query).revenueByPeriod(day(2025, 11, 1), day(2026, 10, 31), true);
    }

    @Test
    void chartHasEveryDayWithOnlineAndCounterSeparatedAndZeroWhenNothingWasSold() {
        when(query.revenueByPeriod(day(2026, 10, 24), day(2026, 10, 31), false)).thenReturn(Map.of(
                LocalDate.of(2026, 10, 29), new BigDecimal[]{BigDecimal.valueOf(480_000), BigDecimal.valueOf(450_000)}));

        var points = service.overview("7d").revenue();

        assertThat(points).extracting(RevenuePoint::label)
                .containsExactly("24/10", "25/10", "26/10", "27/10", "28/10", "29/10", "30/10");
        RevenuePoint sold = points.get(5);
        assertThat(sold.online()).isEqualByComparingTo("480000");
        assertThat(sold.pos()).isEqualByComparingTo("450000");
        assertThat(points.get(0).online()).isEqualByComparingTo("0");
        assertThat(points.get(0).pos()).isEqualByComparingTo("0");
    }

    @Test
    void rangeIsTrimmedAndCaseInsensitiveAndAnythingElseIsRefused() {
        assertThat(service.overview(" 30D ").range()).isEqualTo("30d");
        assertThatThrownBy(() -> service.overview("1y")).isInstanceOf(BadRequestException.class);
    }

    @Test
    void everyOnlineOrderStatusIsListedWithZeroWhenItHasNoOrder() {
        when(query.onlineOrdersByStatus()).thenReturn(Map.of("completed", 1L));

        var byStatus = service.overview("7d").onlineOrdersByStatus();

        assertThat(byStatus).hasSize(InvoiceStatus.values().length);
        assertThat(byStatus).filteredOn(count -> count.status().equals("completed"))
                .extracting(StatusCount::count).containsExactly(1L);
        assertThat(byStatus).filteredOn(count -> !count.status().equals("completed"))
                .extracting(StatusCount::count).containsOnly(0L);
    }
}
