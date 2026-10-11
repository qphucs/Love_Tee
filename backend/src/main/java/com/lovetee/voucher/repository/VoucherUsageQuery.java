package com.lovetee.voucher.repository;

import com.lovetee.voucher.dto.response.AdminVoucherDtos.VoucherInvoice;
import com.lovetee.voucher.dto.response.AdminVoucherDtos.VoucherUsageStats;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.util.List;

/**
 * Invoices that used a voucher and the money it gave (plain SQL). An invoice cancelled or refunded gave the voucher
 * back: it is listed with its status but not counted in the totals.
 */
@Repository
@RequiredArgsConstructor
public class VoucherUsageQuery {

    private static final String FROM = """
            FROM invoice_vouchers iv
            JOIN invoices i ON i.invoice_id = iv.invoice_id
            LEFT JOIN customer_profiles c ON c.customer_id = i.customer_id
            LEFT JOIN stores st ON st.store_id = i.store_id
            WHERE iv.voucher_id = :voucherId
            """;

    private final NamedParameterJdbcTemplate jdbc;

    public VoucherUsageStats stats(int voucherId) {
        return jdbc.queryForObject("""
                SELECT COUNT(CASE WHEN i.invoice_status NOT IN ('cancelled', 'refunded') THEN 1 END) AS invoice_count,
                       COALESCE(SUM(CASE WHEN i.invoice_status NOT IN ('cancelled', 'refunded') THEN iv.discount_amount END), 0) AS total_discount,
                       (SELECT COUNT(*) FROM customer_vouchers cv WHERE cv.voucher_id = :voucherId AND cv.status <> 'cancelled'
                          AND (cv.milestone_id IS NOT NULL OR cv.used_at IS NULL OR cv.assigned_at <> cv.used_at)) AS issued
                """ + FROM, new MapSqlParameterSource("voucherId", voucherId),
                (rs, n) -> new VoucherUsageStats(rs.getLong("issued"), rs.getLong("invoice_count"), rs.getBigDecimal("total_discount")));
    }

    public List<VoucherInvoice> invoices(int voucherId, int offset, int limit) {
        return jdbc.query("""
                SELECT i.invoice_id, i.invoice_code, i.invoice_channel, i.invoice_status, st.store_name,
                       COALESCE(c.full_name, i.buyer_name, i.receiver_name) AS buyer, c.customer_code,
                       iv.discount_amount, i.grand_total, i.created_at
                """ + FROM + """
                ORDER BY i.created_at DESC, i.invoice_id DESC
                OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY
                """, new MapSqlParameterSource("voucherId", voucherId).addValue("offset", offset).addValue("limit", limit),
                (rs, n) -> {
                    Timestamp created = rs.getTimestamp("created_at");
                    return new VoucherInvoice(rs.getLong("invoice_id"), rs.getString("invoice_code"),
                            rs.getString("invoice_channel"), rs.getString("invoice_status"), rs.getString("store_name"),
                            rs.getString("buyer"), rs.getString("customer_code"), rs.getBigDecimal("discount_amount"),
                            rs.getBigDecimal("grand_total"), created == null ? null : created.toLocalDateTime());
                });
    }

    public long countInvoices(int voucherId) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) " + FROM, new MapSqlParameterSource("voucherId", voucherId), Long.class);
        return total == null ? 0 : total;
    }
}
