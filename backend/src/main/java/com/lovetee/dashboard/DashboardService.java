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
import java.util.Locale;
import java.util.Map;

/**
 * Admin dashboard of the one shop. range: 7d (default) | 30d | 12m; channel: all (default) | online | pos.
 * Sales metrics compare the selected channel and period with the same channel over the preceding period.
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
        return overview(range, "all");
    }

    public Overview overview(String range, String channel) {
        Period p = period(range);
        String selectedChannel = channel(channel);
        LocalDateTime start = p.start(), end = p.end(), previousStart = p.previousStart();

        Kpis kpis = new Kpis(query.revenue(start, end, selectedChannel), query.revenue(previousStart, start, selectedChannel),
                query.orders(start, end, selectedChannel), query.orders(previousStart, start, selectedChannel), query.pendingOnlineOrders(),
                query.openCustomInquiries(), query.newCouples(start, end), query.newCouples(previousStart, start));

        NetRevenue net = query.netRevenue(start, end, selectedChannel);
        PaymentBreakdown payments = query.paymentBreakdown(start, end, selectedChannel);
        CoupleRevenue couples = query.coupleRevenue(start, end, selectedChannel);
        return new Overview(p.key(), selectedChannel, p.from(), p.to(), kpis,
                net == null ? NetRevenue.EMPTY : net, payments == null ? PaymentBreakdown.EMPTY : payments,
                couples == null ? CoupleRevenue.EMPTY : couples,
                revenueSeries(p.from(), p.to(), p.monthly(), query.revenueByPeriod(start, end, p.monthly(), selectedChannel)),
                byStatus(query.onlineOrdersByStatus()), query.topProducts(start, end, LIST_SIZE, selectedChannel),
                query.lowStock(RECENT_SIZE), query.topVouchers(start, end, LIST_SIZE, selectedChannel),
                query.recentInvoices(RECENT_SIZE, start, end, selectedChannel).stream().map(DashboardService::withLabel).toList());
    }

    /**
     * Excel report of the period: overview, revenue per day / month, every invoice counted in the revenue (their totals
     * add up to the revenue, for reconciliation) and every product sold.
     */
    public ExcelReport exportExcel(String range) {
        return exportExcel(range, "all");
    }

    public ExcelReport exportExcel(String range, String channel) {
        Period p = period(range);
        String selectedChannel = channel(channel);
        Overview overview = overview(range, selectedChannel);
        byte[] content = excelExporter.export(overview, query.revenueInvoices(p.start(), p.end(), selectedChannel),
                query.topProducts(p.start(), p.end(), EXPORT_PRODUCTS, selectedChannel));
        String fileName = "bao-cao-doanh-thu-" + selectedChannel + "-" + p.from() + "-den-" + p.to() + ".xlsx";
        return new ExcelReport(fileName, content);
    }

    private static String channel(String value) {
        String key = value == null || value.isBlank() ? "all" : value.trim().toLowerCase(Locale.ROOT);
        if (!key.equals("all") && !key.equals("online") && !key.equals("pos")) {
            throw new BadRequestException("channel chỉ nhận all, online hoặc pos");
        }
        return key;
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
