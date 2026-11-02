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
    /** Products listed in the Excel report (every product sold in a normal period). */
    static final int EXPORT_PRODUCTS = 200;
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM");
    private static final DateTimeFormatter MONTH = DateTimeFormatter.ofPattern("MM/yyyy");

    private final DashboardQuery query;
    private final DashboardExcelExporter excelExporter;
    private final Clock clock;

    /** range 7d | 30d | 12m as dates: [start, end) and the period of the same length just before it. */
    private record Period(String key, LocalDate from, LocalDate to, boolean monthly,
                          LocalDateTime start, LocalDateTime end, LocalDateTime previousStart) {
    }

    private Period period(String range) {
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
        return new Period(key, from, today, monthly, start, end, previousStart);
    }

    public Overview overview(String range) {
        Period p = period(range);
        LocalDateTime start = p.start(), end = p.end(), previousStart = p.previousStart();

        // goods given back at the counter come off the revenue of the day they came back
        CounterReturns returns = returnsOf(start, end);
        Kpis kpis = new Kpis(revenueOf(start, end).subtract(returns.value()),
                revenueOf(previousStart, start).subtract(returnsOf(previousStart, start).value()),
                query.orders(start, end), query.orders(previousStart, start), query.pendingOnlineOrders(),
                query.openCustomInquiries(), query.newCouples(start, end), query.newCouples(previousStart, start));

        NetRevenue sold = query.netRevenue(start, end);
        NetRevenue net = (sold == null ? NetRevenue.EMPTY : sold).withReturns(returns);
        CoupleRevenue couples = query.coupleRevenue(start, end);
        return new Overview(p.key(), p.from(), p.to(), kpis,
                net, couples == null ? CoupleRevenue.EMPTY : couples,
                revenueSeries(p.from(), p.to(), p.monthly(), query.revenueByPeriod(start, end, p.monthly())),
                byStatus(query.onlineOrdersByStatus()), query.topProducts(start, end, LIST_SIZE),
                query.lowStock(RECENT_SIZE), query.topVouchers(start, end, LIST_SIZE),
                query.recentInvoices(RECENT_SIZE).stream().map(DashboardService::withLabel).toList());
    }

    /**
     * Excel report of the period: overview, revenue per day / month, every invoice counted in the revenue (their totals
     * add up to the revenue, for reconciliation) and every product sold.
     */
    public ExcelReport exportExcel(String range) {
        Period p = period(range);
        Overview overview = overview(range);
        byte[] content = excelExporter.export(overview, query.revenueInvoices(p.start(), p.end()),
                query.topProducts(p.start(), p.end(), EXPORT_PRODUCTS));
        String fileName = "bao-cao-doanh-thu-" + p.from() + "-den-" + p.to() + ".xlsx";
        return new ExcelReport(fileName, content);
    }

    private BigDecimal revenueOf(LocalDateTime from, LocalDateTime to) {
        BigDecimal revenue = query.revenue(from, to);
        return revenue == null ? BigDecimal.ZERO : revenue;
    }

    private CounterReturns returnsOf(LocalDateTime from, LocalDateTime to) {
        CounterReturns returns = query.counterReturns(from, to);
        return returns == null ? CounterReturns.NONE : returns;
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
