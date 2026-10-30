package com.lovetee.dashboard;

import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.dashboard.DashboardDtos.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

/**
 * Admin dashboard of the one shop: online orders and counter sales are counted together. range: 7d (default) | 30d |
 * 12m. The KPIs compare the period with the same length just before it.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class DashboardService {

    static final int LIST_SIZE = 5;
    static final int RECENT_SIZE = 8;
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM");
    private static final DateTimeFormatter MONTH = DateTimeFormatter.ofPattern("MM/yyyy");

    private final DashboardQuery query;
    private final Clock clock;

    public Overview overview(String range) {
        String key = range == null || range.isBlank() ? "7d" : range.trim().toLowerCase();
        LocalDate today = LocalDate.now(clock);
        boolean monthly = key.equals("12m");
        LocalDate from = switch (key) {
            case "7d" -> today.minusDays(6);
            case "30d" -> today.minusDays(29);
            case "12m" -> today.withDayOfMonth(1).minusMonths(11);
            default -> throw new BadRequestException("range chỉ nhận 7d, 30d hoặc 12m");
        };
        LocalDateTime start = from.atStartOfDay();
        LocalDateTime end = today.plusDays(1).atStartOfDay();
        // the period just before, with the same length (12m: the 12 months before)
        LocalDateTime previousStart = monthly ? start.minusMonths(12) : start.minusDays(end.toLocalDate().toEpochDay() - from.toEpochDay());

        Kpis kpis = new Kpis(query.revenue(start, end), query.revenue(previousStart, start),
                query.orders(start, end), query.orders(previousStart, start), query.pendingOnlineOrders(),
                query.openCustomInquiries(), query.newCouples(start, end), query.newCouples(previousStart, start));

        return new Overview(key, from, today, kpis, revenueSeries(from, today, monthly, query.revenueByPeriod(start, end, monthly)),
                byStatus(query.onlineOrdersByStatus()), query.topProducts(start, end, LIST_SIZE),
                query.lowStock(RECENT_SIZE), query.topVouchers(start, end, LIST_SIZE),
                query.recentInvoices(RECENT_SIZE).stream().map(DashboardService::withLabel).toList());
    }

    /** Every day / month of the period, 0 where nothing was sold. */
    private static List<RevenuePoint> revenueSeries(LocalDate from, LocalDate to, boolean monthly,
                                                    Map<LocalDate, BigDecimal[]> sold) {
        List<RevenuePoint> points = new ArrayList<>();
        for (LocalDate date = from; !date.isAfter(to); date = monthly ? date.plusMonths(1) : date.plusDays(1)) {
            BigDecimal[] amounts = sold.getOrDefault(date, new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            points.add(new RevenuePoint(date, date.format(monthly ? MONTH : DAY), amounts[0], amounts[1]));
        }
        return points;
    }

    private static List<StatusCount> byStatus(Map<String, Long> counts) {
        return Arrays.stream(InvoiceStatus.values())
                .map(status -> new StatusCount(status.getCode(), status.getLabel(), counts.getOrDefault(status.getCode(), 0L)))
                .toList();
    }

    private static RecentInvoice withLabel(RecentInvoice invoice) {
        String label = InvoiceStatus.fromCode(invoice.invoiceStatus()).map(InvoiceStatus::getLabel).orElse(invoice.invoiceStatus());
        return new RecentInvoice(invoice.invoiceId(), invoice.invoiceCode(), invoice.channel(), invoice.customerName(),
                invoice.grandTotal(), invoice.invoiceStatus(), label, invoice.createdAt());
    }
}
