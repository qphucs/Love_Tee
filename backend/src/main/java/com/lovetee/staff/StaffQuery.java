package com.lovetee.staff;

import com.lovetee.staff.dto.StaffDtos.StaffSales;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.LocalDateTime;

/** Counter sales of a staff member (plain SQL). */
@Repository
@RequiredArgsConstructor
public class StaffQuery {

    private final NamedParameterJdbcTemplate jdbc;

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
}
