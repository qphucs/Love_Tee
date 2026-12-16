package com.lovetee.dashboard;

import com.lovetee.dashboard.DashboardDtos.*;
import com.lovetee.inventory.repository.StockQuery;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Plain SQL for the admin dashboard. Periods are [from, to): revenue on invoices.completed_at (an order is revenue of
 * the day it was completed), order counts on invoices.created_at (the day it was placed).
 */
@Repository
@RequiredArgsConstructor
public class DashboardQuery {

    /** Revenue: completed and paid. Orders: not cancelled / refunded. */
    private static final String PAID = "i.invoice_status = 'completed' AND i.payment_status = 'paid'";
    private static final String COUNTED = "i.invoice_status NOT IN ('cancelled', 'refunded')";
    private static final String CHANNEL = " AND (:channel = 'all' OR i.invoice_channel = :channel)";

    private final NamedParameterJdbcTemplate jdbc;

    public BigDecimal revenue(LocalDateTime from, LocalDateTime to, String channel) {
        return jdbc.queryForObject("SELECT COALESCE(SUM(i.grand_total), 0) FROM invoices i WHERE " + PAID
                + " AND i.completed_at >= :from AND i.completed_at < :to" + CHANNEL,
                period(from, to, channel), BigDecimal.class);
    }

    /**
     * Net revenue components over the invoices completed in [from, to) that were paid or refunded since: goods
     * (subtotal + customization), shipping charged, discounts, and the grand totals given back by refunds.
     */
    public NetRevenue netRevenue(LocalDateTime from, LocalDateTime to, String channel) {
        return jdbc.queryForObject("""
                SELECT COALESCE(SUM(i.subtotal_amount + i.customization_fee), 0) AS goods,
                       COALESCE(SUM(i.shipping_fee), 0) AS shipping,
                       COALESCE(SUM(i.discount_amount), 0) AS discounts,
                       COALESCE(SUM(CASE WHEN i.invoice_status = 'refunded' THEN i.grand_total ELSE 0 END), 0) AS refunds,
                       COUNT(CASE WHEN i.invoice_status = 'refunded' THEN 1 END) AS refunded_invoices
                FROM invoices i
                WHERE ((""" + PAID + ") OR i.invoice_status = 'refunded')" + """
                  AND i.completed_at >= :from AND i.completed_at < :to
                """ + CHANNEL, period(from, to, channel),
                (rs, n) -> NetRevenue.of(rs.getBigDecimal("goods"), rs.getBigDecimal("shipping"),
                        rs.getBigDecimal("discounts"), rs.getBigDecimal("refunds"), rs.getLong("refunded_invoices")));
    }

    /**
     * Goods given back in [from, to) (by pos_returns.created_at, the day they came back): counter returns and returns of
     * online orders, of the channel asked. The shipping fee given back with them is included.
     */
    public CounterReturns counterReturns(LocalDateTime from, LocalDateTime to, String channel) {
        return jdbc.queryForObject("""
                SELECT COALESCE(SUM(r.returned_value), 0) AS value, COUNT(*) AS returns
                FROM pos_returns r JOIN invoices i ON i.invoice_id = r.invoice_id
                WHERE r.created_at >= :from AND r.created_at < :to
                """ + CHANNEL, period(from, to, channel), (rs, n) -> new CounterReturns(rs.getBigDecimal("value"), rs.getLong("returns")));
    }

    /** Cash includes POS cash and online COD; pending and refunded payment transactions are excluded. */
    public PaymentBreakdown paymentBreakdown(LocalDateTime from, LocalDateTime to, String channel) {
        return jdbc.queryForObject("""
                SELECT COALESCE(SUM(CASE WHEN pt.payment_method IN ('cash', 'cod') THEN pt.amount ELSE 0 END), 0) AS cash,
                       COALESCE(SUM(CASE WHEN pt.payment_method IN ('bank_transfer', 'vnpay') THEN pt.amount ELSE 0 END), 0) AS bank_transfer
                FROM payment_transactions pt
                JOIN invoices i ON i.invoice_id = pt.invoice_id
                WHERE pt.status = 'success' AND i.invoice_status = 'completed' AND i.payment_status = 'paid'
                  AND i.completed_at >= :from AND i.completed_at < :to
                """ + CHANNEL, period(from, to, channel),
                (rs, n) -> new PaymentBreakdown(rs.getBigDecimal("cash"), rs.getBigDecimal("bank_transfer")));
    }

    /** Couple revenue: invoices of customers in a couple paired before the invoice was completed (and not ended then). */
    private static final String OF_A_COUPLE = """
             EXISTS (SELECT 1 FROM couples cp
                     WHERE i.customer_id IN (cp.owner_customer_id, cp.partner_customer_id)
                       AND cp.paired_at IS NOT NULL AND cp.paired_at <= i.completed_at
                       AND (cp.ended_at IS NULL OR cp.ended_at > i.completed_at))""";

    public CoupleRevenue coupleRevenue(LocalDateTime from, LocalDateTime to, String channel) {
        MapSqlParameterSource params = period(from, to, channel);
        Object[] sold = jdbc.queryForObject("SELECT COALESCE(SUM(i.grand_total), 0) AS revenue, COUNT(*) AS invoices"
                        + " FROM invoices i WHERE " + PAID + " AND i.completed_at >= :from AND i.completed_at < :to" + CHANNEL + " AND "
                        + OF_A_COUPLE, params,
                (rs, n) -> new Object[]{rs.getBigDecimal("revenue"), rs.getLong("invoices")});
        Object[] vouchers = jdbc.queryForObject("""
                SELECT COUNT(*) AS uses, COALESCE(SUM(iv.discount_amount), 0) AS discount
                FROM invoice_vouchers iv
                JOIN invoices i ON i.invoice_id = iv.invoice_id
                JOIN vouchers vc ON vc.voucher_id = iv.voucher_id
                WHERE vc.is_couple_only = 1 AND\s""" + PAID + """
                  AND i.completed_at >= :from AND i.completed_at < :to
                """ + CHANNEL, params, (rs, n) -> new Object[]{rs.getLong("uses"), rs.getBigDecimal("discount")});
        return new CoupleRevenue((BigDecimal) sold[0], (Long) sold[1], (Long) vouchers[0], (BigDecimal) vouchers[1]);
    }

    public long orders(LocalDateTime from, LocalDateTime to, String channel) {
        return count("SELECT COUNT(*) FROM invoices i WHERE " + COUNTED
                + " AND i.created_at >= :from AND i.created_at < :to" + CHANNEL, period(from, to, channel));
    }

    public long pendingOnlineOrders() {
        return count("SELECT COUNT(*) FROM invoices WHERE invoice_channel = 'online' AND invoice_status = 'pending'",
                new MapSqlParameterSource());
    }

    /** Custom inquiries the shop has not accepted or cancelled yet. */
    public long openCustomInquiries() {
        return count("SELECT COUNT(*) FROM custom_inquiries WHERE status = 'pending'", new MapSqlParameterSource());
    }

    public long newCouples(LocalDateTime from, LocalDateTime to) {
        return count("SELECT COUNT(*) FROM couples WHERE paired_at >= :from AND paired_at < :to", period(from, to, "all"));
    }

    /** Paid revenue per day (monthly = false) or per month (monthly = true): key = first day, value = {online, pos}. */
    public Map<LocalDate, BigDecimal[]> revenueByPeriod(LocalDateTime from, LocalDateTime to, boolean monthly, String channel) {
        String bucket = monthly ? "DATEFROMPARTS(YEAR(i.completed_at), MONTH(i.completed_at), 1)" : "CAST(i.completed_at AS DATE)";
        Map<LocalDate, BigDecimal[]> result = new HashMap<>();
        jdbc.query("SELECT " + bucket + " AS bucket,"
                        + " COALESCE(SUM(CASE WHEN i.invoice_channel = 'online' THEN i.grand_total END), 0) AS online,"
                        + " COALESCE(SUM(CASE WHEN i.invoice_channel = 'pos' THEN i.grand_total END), 0) AS pos"
                        + " FROM invoices i WHERE " + PAID + " AND i.completed_at >= :from AND i.completed_at < :to" + CHANNEL
                        + " GROUP BY " + bucket,
                period(from, to, channel), rs -> {
                    result.put(rs.getDate("bucket").toLocalDate(),
                            new BigDecimal[]{rs.getBigDecimal("online"), rs.getBigDecimal("pos")});
                });
        return result;
    }

    public Map<String, Long> onlineOrdersByStatus() {
        Map<String, Long> result = new HashMap<>();
        jdbc.query("SELECT invoice_status, COUNT(*) AS total FROM invoices WHERE invoice_channel = 'online' GROUP BY invoice_status",
                new MapSqlParameterSource(), rs -> {
                    result.put(rs.getString("invoice_status"), rs.getLong("total"));
                });
        return result;
    }

    public List<TopProduct> topProducts(LocalDateTime from, LocalDateTime to, int limit, String channel) {
        return jdbc.query("""
                SELECT TOP (:limit) p.product_id, p.product_code, p.product_name,
                       SUM(d.quantity) AS quantity, SUM(d.line_total) AS revenue
                FROM invoice_details d
                JOIN invoices i ON i.invoice_id = d.invoice_id
                JOIN product_variants v ON v.variant_id = d.variant_id
                JOIN products p ON p.product_id = v.product_id
                WHERE\s""" + PAID + """
                  AND p.is_gift = 0
                  AND i.completed_at >= :from AND i.completed_at < :to
                """ + CHANNEL + """
                GROUP BY p.product_id, p.product_code, p.product_name
                ORDER BY SUM(d.quantity) DESC, SUM(d.line_total) DESC, p.product_id
                """, period(from, to, channel).addValue("limit", limit),
                (rs, n) -> new TopProduct(rs.getLong("product_id"), rs.getString("product_code"),
                        rs.getString("product_name"), rs.getLong("quantity"), rs.getBigDecimal("revenue")));
    }

    /** Sellable SKUs that can sell at most LOW_STOCK more units, fewest first. */
    public List<LowStock> lowStock(int limit) {
        return jdbc.query("""
                SELECT TOP (:limit) v.variant_id, v.sku, p.product_name, v.size, v.color,
                       COALESCE(i.stock_quantity, 0) AS stock, COALESCE(r.reserved, 0) AS reserved
                FROM product_variants v
                JOIN products p ON p.product_id = v.product_id
                LEFT JOIN inventories i ON i.variant_id = v.variant_id
                LEFT JOIN (SELECT d.variant_id, SUM(d.quantity) AS reserved
                           FROM invoice_details d
                           JOIN invoices o ON o.invoice_id = d.invoice_id
                           WHERE o.invoice_channel = 'online' AND o.invoice_status = 'pending' AND d.variant_id IS NOT NULL
                           GROUP BY d.variant_id) r ON r.variant_id = v.variant_id
                WHERE p.deleted_at IS NULL AND p.is_active = 1 AND v.is_active = 1
                  AND COALESCE(i.stock_quantity, 0) - COALESCE(r.reserved, 0) <= :low
                ORDER BY COALESCE(i.stock_quantity, 0) - COALESCE(r.reserved, 0), p.product_name, v.sku
                """, new MapSqlParameterSource("limit", limit).addValue("low", StockQuery.LOW_STOCK),
                (rs, n) -> {
                    int stock = rs.getInt("stock");
                    int reserved = rs.getInt("reserved");
                    return new LowStock(rs.getInt("variant_id"), rs.getString("sku"), rs.getString("product_name"),
                            rs.getString("size"), rs.getString("color"), stock, reserved, Math.max(0, stock - reserved));
                });
    }

    public List<TopVoucher> topVouchers(LocalDateTime from, LocalDateTime to, int limit, String channel) {
        return jdbc.query("""
                SELECT TOP (:limit) vc.code, vc.title, COUNT(*) AS uses, SUM(iv.discount_amount) AS total_discount
                FROM invoice_vouchers iv
                JOIN invoices i ON i.invoice_id = iv.invoice_id
                JOIN vouchers vc ON vc.voucher_id = iv.voucher_id
                WHERE\s""" + COUNTED + """
                  AND i.created_at >= :from AND i.created_at < :to
                """ + CHANNEL + """
                GROUP BY vc.voucher_id, vc.code, vc.title
                ORDER BY COUNT(*) DESC, SUM(iv.discount_amount) DESC
                """, period(from, to, channel).addValue("limit", limit),
                (rs, n) -> new TopVoucher(rs.getString("code"), rs.getString("title"), rs.getLong("uses"),
                        rs.getBigDecimal("total_discount")));
    }

    /** Every invoice counted in revenue(from, to), in completion order: their grand totals add up to that revenue. */
    public List<RevenueInvoice> revenueInvoices(LocalDateTime from, LocalDateTime to, String channel) {
        return jdbc.query("""
                SELECT i.invoice_code, i.invoice_channel, i.created_at, i.completed_at,
                       i.subtotal_amount + i.customization_fee AS subtotal, i.discount_amount, i.shipping_fee, i.grand_total,
                       COALESCE(i.receiver_name, i.buyer_name, c.full_name) AS customer_name
                FROM invoices i
                LEFT JOIN customer_profiles c ON c.customer_id = i.customer_id
                WHERE\s""" + PAID + """
                  AND i.completed_at >= :from AND i.completed_at < :to
                """ + CHANNEL + """
                ORDER BY i.completed_at, i.invoice_id
                """, period(from, to, channel),
                (rs, n) -> new RevenueInvoice(rs.getString("invoice_code"), rs.getString("invoice_channel"),
                        rs.getString("customer_name"), rs.getTimestamp("created_at").toLocalDateTime(),
                        rs.getTimestamp("completed_at").toLocalDateTime(), rs.getBigDecimal("subtotal"),
                        rs.getBigDecimal("discount_amount"), rs.getBigDecimal("shipping_fee"), rs.getBigDecimal("grand_total")));
    }

    public List<RecentInvoice> recentInvoices(int limit, LocalDateTime from, LocalDateTime to, String channel) {
        return jdbc.query("""
                SELECT TOP (:limit) i.invoice_id, i.invoice_code, i.invoice_channel, i.grand_total, i.invoice_status,
                       i.created_at, COALESCE(i.receiver_name, i.buyer_name, c.full_name) AS customer_name
                FROM invoices i
                LEFT JOIN customer_profiles c ON c.customer_id = i.customer_id
                WHERE i.created_at >= :from AND i.created_at < :to
                """ + CHANNEL + """
                ORDER BY i.created_at DESC, i.invoice_id DESC
                """, period(from, to, channel).addValue("limit", limit),
                (rs, n) -> {
                    Timestamp created = rs.getTimestamp("created_at");
                    return new RecentInvoice(rs.getLong("invoice_id"), rs.getString("invoice_code"),
                            rs.getString("invoice_channel"), rs.getString("customer_name"), rs.getBigDecimal("grand_total"),
                            rs.getString("invoice_status"), null, created == null ? null : created.toLocalDateTime());
                });
    }

    private long count(String sql, MapSqlParameterSource params) {
        Long total = jdbc.queryForObject(sql, params, Long.class);
        return total == null ? 0 : total;
    }

    private static MapSqlParameterSource period(LocalDateTime from, LocalDateTime to, String channel) {
        return new MapSqlParameterSource("from", Timestamp.valueOf(from)).addValue("to", Timestamp.valueOf(to))
                .addValue("channel", channel);
    }
}
