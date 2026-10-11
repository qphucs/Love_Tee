package com.lovetee.staff;

import com.lovetee.staff.dto.StaffDtos.ShiftRow;
import com.lovetee.staff.dto.StaffDtos.StaffSales;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;

/** POS shifts and counter sales of a staff member (plain SQL: totals per shift). */
@Repository
@RequiredArgsConstructor
public class StaffQuery {

    private static final String SHIFT_FROM = """
            FROM pos_shifts sh
            JOIN stores st ON st.store_id = sh.store_id
            OUTER APPLY (
                SELECT COUNT(*) AS invoice_count, COALESCE(SUM(i.grand_total), 0) AS revenue
                FROM invoices i
                WHERE i.shift_id = sh.shift_id AND i.invoice_status = 'completed'
            ) s
            WHERE sh.staff_id = :staffId
            """;

    private final NamedParameterJdbcTemplate jdbc;

    public List<ShiftRow> shifts(int staffId, int offset, int limit) {
        return jdbc.query("""
                SELECT sh.shift_id, st.store_name, sh.opened_at, sh.closed_at, sh.initial_cash, sh.expected_cash,
                       sh.actual_cash, s.invoice_count, s.revenue
                """ + SHIFT_FROM + """
                ORDER BY sh.opened_at DESC, sh.shift_id DESC
                OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY
                """, new MapSqlParameterSource("staffId", staffId).addValue("offset", offset).addValue("limit", limit),
                (rs, n) -> {
                    BigDecimal expected = rs.getBigDecimal("expected_cash");
                    BigDecimal actual = rs.getBigDecimal("actual_cash");
                    return new ShiftRow(rs.getInt("shift_id"), rs.getString("store_name"), toLocal(rs.getTimestamp("opened_at")),
                            toLocal(rs.getTimestamp("closed_at")), rs.getBigDecimal("initial_cash"), expected, actual,
                            expected == null || actual == null ? null : actual.subtract(expected),
                            rs.getLong("invoice_count"), rs.getBigDecimal("revenue"));
                });
    }

    public long countShifts(int staffId) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) " + SHIFT_FROM, new MapSqlParameterSource("staffId", staffId), Long.class);
        return total == null ? 0 : total;
    }

    /** Completed POS invoices sold by the staff member: all time and since monthStart. */
    public StaffSales sales(int staffId, LocalDateTime monthStart) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) AS invoice_count, COALESCE(SUM(i.grand_total), 0) AS revenue,
                       COUNT(CASE WHEN i.created_at >= :monthStart THEN 1 END) AS month_count,
                       COALESCE(SUM(CASE WHEN i.created_at >= :monthStart THEN i.grand_total END), 0) AS month_revenue
                FROM invoices i
                WHERE i.seller_staff_id = :staffId AND i.invoice_channel = 'pos' AND i.invoice_status = 'completed'
                """, new MapSqlParameterSource("staffId", staffId).addValue("monthStart", Timestamp.valueOf(monthStart)),
                (rs, n) -> new StaffSales(rs.getLong("invoice_count"), rs.getBigDecimal("revenue"), rs.getLong("month_count"),
                        rs.getBigDecimal("month_revenue")));
    }

    private static LocalDateTime toLocal(Timestamp timestamp) {
        return timestamp == null ? null : timestamp.toLocalDateTime();
    }
}
