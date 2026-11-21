package com.lovetee.couple.repository;

import com.lovetee.couple.dto.response.CoupleInsightResponse.CoupleOrder;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

/** Orders of the members of a couple since they paired (both channels; plain SQL on the invoices). */
@Repository
@RequiredArgsConstructor
public class CoupleInsightQuery {

    private static final String FROM = """
            FROM invoices i
            LEFT JOIN customer_profiles c ON c.customer_id = i.customer_id
            WHERE i.customer_id IN (:memberIds) AND i.created_at >= :pairedAt
            """;

    private final NamedParameterJdbcTemplate jdbc;

    /** [orders not cancelled / refunded, money of the completed and paid ones]. */
    public Object[] totals(Collection<Integer> memberIds, LocalDateTime pairedAt) {
        return jdbc.queryForObject("""
                SELECT COUNT(CASE WHEN i.invoice_status NOT IN ('cancelled', 'refunded') THEN 1 END) AS orders,
                       COALESCE(SUM(CASE WHEN i.invoice_status = 'completed' AND i.payment_status = 'paid'
                                         THEN i.grand_total END), 0) AS spent
                """ + FROM, params(memberIds, pairedAt),
                (rs, n) -> new Object[]{rs.getLong("orders"), rs.getBigDecimal("spent")});
    }

    /** The latest orders, newest first. */
    public List<CoupleOrder> latest(Collection<Integer> memberIds, LocalDateTime pairedAt, int limit) {
        return jdbc.query("SELECT TOP (:limit) i.invoice_id, i.invoice_code, COALESCE(c.full_name, i.buyer_name) AS buyer,"
                        + " i.invoice_channel, i.invoice_status, i.grand_total, i.created_at\n" + FROM
                        + "ORDER BY i.created_at DESC, i.invoice_id DESC\n",
                params(memberIds, pairedAt).addValue("limit", limit),
                (rs, n) -> new CoupleOrder(rs.getLong("invoice_id"), rs.getString("invoice_code"), rs.getString("buyer"),
                        rs.getString("invoice_channel"), rs.getString("invoice_status"), rs.getBigDecimal("grand_total"),
                        rs.getTimestamp("created_at").toLocalDateTime()));
    }

    private static MapSqlParameterSource params(Collection<Integer> memberIds, LocalDateTime pairedAt) {
        return new MapSqlParameterSource("memberIds", memberIds).addValue("pairedAt", pairedAt);
    }
}
