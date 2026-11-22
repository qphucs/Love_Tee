package com.lovetee.dashboard;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** GET /admin/dashboard: overview of the one shop (online orders and counter sales together). */
public final class DashboardDtos {

    private DashboardDtos() {
    }

    /**
     * Revenue = grand total of the completed and paid invoices (online and counter). Orders = invoices not cancelled /
     * refunded. "Previous" is the same number of days just before the period, for the trend.
     */
    public record Kpis(BigDecimal revenue, BigDecimal previousRevenue, long orders, long previousOrders,
                       long pendingOnlineOrders, long openCustomInquiries, long newCouples, long previousNewCouples) {
    }

    /** One point of the revenue chart: a day (7 / 30 days) or a month (12 months). */
    public record RevenuePoint(LocalDate date, String label, BigDecimal online, BigDecimal pos) {
    }

    /** Online orders per status (all time), in the order of the status flow. */
    public record StatusCount(String status, String label, long count) {
    }

    /**
     * Best sellers of the period by quantity, from the same invoices as the revenue (completed and paid, by completion
     * date). revenue = sum of the lines before vouchers and shipping, so it can differ from the revenue KPI.
     */
    public record TopProduct(Long productId, String productCode, String productName, long quantity, BigDecimal revenue) {
    }

    /** Sellable SKU with at most LOW_STOCK units that can still be sold (stock minus pending online orders). */
    public record LowStock(Integer variantId, String sku, String productName, String size, String color, int stock,
                           int reserved, int available) {
    }

    /** Vouchers used the most in the period. */
    public record TopVoucher(String code, String title, long uses, BigDecimal totalDiscount) {
    }

    public record RecentInvoice(Long invoiceId, String invoiceCode, String channel, String customerName,
                                BigDecimal grandTotal, String invoiceStatus, String invoiceStatusLabel,
                                LocalDateTime createdAt) {
    }

    /**
     * Net revenue of the period, the accounting way: gross (goods + shipping charged) − discounts − refunds − counter
     * returns = net. Over the invoices completed in the period that were paid, or refunded since; returns: the goods
     * given back at the counter (đổi / trả) in the period, on the day they came back. net equals the revenue KPI.
     */
    public record NetRevenue(BigDecimal goods, BigDecimal shipping, BigDecimal gross, BigDecimal discounts,
                             BigDecimal refunds, BigDecimal net, long refundedInvoices, BigDecimal returns,
                             long returnCount) {

        public static final NetRevenue EMPTY = of(BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, 0);

        public static NetRevenue of(BigDecimal goods, BigDecimal shipping, BigDecimal discounts, BigDecimal refunds,
                                    long refundedInvoices) {
            BigDecimal gross = goods.add(shipping);
            return new NetRevenue(goods, shipping, gross, discounts, refunds, gross.subtract(discounts).subtract(refunds),
                    refundedInvoices, BigDecimal.ZERO, 0);
        }

        /** The same figures with the counter returns of the period taken off the net. */
        public NetRevenue withReturns(CounterReturns counter) {
            return new NetRevenue(goods, shipping, gross, discounts, refunds, net.add(returns).subtract(counter.value()),
                    refundedInvoices, counter.value(), counter.count());
        }
    }

    /** Goods given back at the counter (pos_returns) in a period, by the day they came back: value and number of returns. */
    public record CounterReturns(BigDecimal value, long count) {

        public static final CounterReturns NONE = new CounterReturns(BigDecimal.ZERO, 0);
    }

    /** Successfully collected cash/COD and bank-transfer payments for the selected period and channel. */
    public record PaymentBreakdown(BigDecimal cash, BigDecimal bankTransfer) {
        public static final PaymentBreakdown EMPTY = new PaymentBreakdown(BigDecimal.ZERO, BigDecimal.ZERO);
    }

    /**
     * LoveTee's own figures: revenue of the customers who were in a paired couple when their invoice was completed, and
     * the Love Day vouchers (couple-only) used on the revenue invoices.
     */
    public record CoupleRevenue(BigDecimal revenue, long invoices, long loveDayVoucherUses, BigDecimal loveDayDiscount) {

        public static final CoupleRevenue EMPTY = new CoupleRevenue(BigDecimal.ZERO, 0, 0, BigDecimal.ZERO);
    }

    /** An invoice counted in the revenue of the period (completed and paid, by completion date): Excel report rows. */
    public record RevenueInvoice(String invoiceCode, String channel, String customerName, LocalDateTime createdAt,
                                 LocalDateTime completedAt, BigDecimal subtotal, BigDecimal discount,
                                 BigDecimal shippingFee, BigDecimal grandTotal) {
    }

    /** The Excel report file of GET /admin/dashboard/export. */
    public record ExcelReport(String fileName, byte[] content) {
    }

    /** range: 7d | 30d | 12m; from / to: the period shown (to included). */
    public record Overview(String range, String channel, LocalDate from, LocalDate to, Kpis kpis, NetRevenue netRevenue,
                           PaymentBreakdown paymentBreakdown, CoupleRevenue coupleRevenue, List<RevenuePoint> revenue,
                           List<StatusCount> onlineOrdersByStatus, List<TopProduct> topProducts,
                           List<LowStock> lowStock, List<TopVoucher> topVouchers, List<RecentInvoice> recentInvoices) {
    }
}
