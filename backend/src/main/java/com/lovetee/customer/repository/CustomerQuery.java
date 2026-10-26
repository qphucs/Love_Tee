package com.lovetee.customer.repository;

import com.lovetee.common.search.KeywordSearch;
import com.lovetee.customer.dto.CustomerDtos.CustomerInvoice;
import com.lovetee.customer.dto.CustomerDtos.CustomerSummary;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Customer list with the order count and the money spent of each customer (plain SQL: filters and sort on these
 * totals). One shop: staff and admin see the same totals (online orders and counter invoices).
 */
@Repository
@RequiredArgsConstructor
public class CustomerQuery {

    /** status: active | blocked; type: online (has an account) | counter (no account). sort: field,asc|desc. */
    public record Criteria(String keyword, String status, String type, String sort) {
    }

    private static final String FROM = """
            FROM customer_profiles c
            LEFT JOIN accounts a ON a.account_id = c.account_id
            OUTER APPLY (
                SELECT COUNT(CASE WHEN i.invoice_status NOT IN ('cancelled', 'refunded') THEN 1 END) AS order_count,
                       COALESCE(SUM(CASE WHEN i.invoice_status = 'completed' AND i.payment_status = 'paid'
                                         THEN i.grand_total END), 0) AS total_spent
                FROM invoices i
                WHERE i.customer_id = c.customer_id
            ) s
            WHERE c.deleted_at IS NULL
            """;

    private static final String COLUMNS = """
            SELECT c.customer_id, c.customer_code, c.full_name, c.phone, c.email, c.gender, c.dob, c.total_points,
                   c.status, c.account_id, CASE WHEN a.role = 'admin' THEN 1 ELSE 0 END AS admin_account,
                   c.created_at, c.updated_at, s.order_count, s.total_spent
            """;

    private static final Map<String, String> SORTS = Map.of(
            "code", "c.customer_id",
            "name", "c.full_name",
            "createdat", "c.created_at",
            "orders", "s.order_count",
            "spent", "s.total_spent",
            "points", "c.total_points");

    private static final RowMapper<CustomerSummary> ROW = (rs, n) -> {
        Date dob = rs.getDate("dob");
        return new CustomerSummary(rs.getLong("customer_id"), rs.getString("customer_code"), rs.getString("full_name"),
                rs.getString("phone"), rs.getString("email"), rs.getString("gender"), dob == null ? null : dob.toLocalDate(),
                rs.getInt("total_points"), rs.getString("status"), rs.getObject("account_id") != null,
                rs.getInt("admin_account") == 1,
                rs.getLong("order_count"), rs.getBigDecimal("total_spent"), toLocal(rs.getTimestamp("created_at")),
                toLocal(rs.getTimestamp("updated_at")));
    };

    private final NamedParameterJdbcTemplate jdbc;

    public List<CustomerSummary> search(Criteria criteria, int offset, int limit) {
        String sql = COLUMNS + FROM + where(criteria) + orderBy(criteria.sort()) + "OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY";
        return jdbc.query(sql, params(criteria).addValue("offset", offset).addValue("limit", limit), ROW);
    }

    public long count(Criteria criteria) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) " + FROM + where(criteria), params(criteria), Long.class);
        return total == null ? 0 : total;
    }

    public Optional<CustomerSummary> findOne(long customerId) {
        return jdbc.query(COLUMNS + FROM + "  AND c.customer_id = :customerId\n",
                new MapSqlParameterSource("customerId", customerId), ROW).stream().findFirst();
    }

    /** Invoices of a customer, newest first. */
    public List<CustomerInvoice> invoices(long customerId, int offset, int limit) {
        return jdbc.query("""
                SELECT i.invoice_id, i.invoice_code, i.invoice_channel, i.invoice_status, i.payment_status,
                       i.grand_total, i.created_at
                """ + INVOICES_FROM + """
                ORDER BY i.created_at DESC, i.invoice_id DESC
                OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY
                """, new MapSqlParameterSource("customerId", customerId).addValue("offset", offset).addValue("limit", limit),
                (rs, n) -> new CustomerInvoice(rs.getLong("invoice_id"), rs.getString("invoice_code"),
                        rs.getString("invoice_channel"), rs.getString("invoice_status"), rs.getString("payment_status"),
                        rs.getBigDecimal("grand_total"), toLocal(rs.getTimestamp("created_at"))));
    }

    public long countInvoices(long customerId) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) " + INVOICES_FROM, new MapSqlParameterSource("customerId", customerId),
                Long.class);
        return total == null ? 0 : total;
    }

    private static final String INVOICES_FROM = """
            FROM invoices i
            WHERE i.customer_id = :customerId
            """;

    private static String where(Criteria criteria) {
        StringBuilder where = new StringBuilder();
        if (criteria.keyword() != null && !criteria.keyword().isBlank()) {
            where.append("  AND ").append(KeywordSearch.sqlAnyContains("keyword", "c.customer_code", "c.full_name", "c.phone", "c.email"))
                    .append('\n');
        }
        if ("active".equalsIgnoreCase(criteria.status()) || "blocked".equalsIgnoreCase(criteria.status())) {
            where.append("  AND c.status = :status\n");
        }
        if ("online".equalsIgnoreCase(criteria.type())) {
            where.append("  AND c.account_id IS NOT NULL\n");
        } else if ("counter".equalsIgnoreCase(criteria.type())) {
            where.append("  AND c.account_id IS NULL\n");
        }
        return where.toString();
    }

    private static String orderBy(String sort) {
        String column = "c.customer_id";
        String direction = "DESC";
        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.trim().toLowerCase(Locale.ROOT).split(",");
            column = SORTS.getOrDefault(parts[0], column);
            direction = parts.length > 1 && parts[1].equals("asc") ? "ASC" : "DESC";
        }
        // the id breaks ties (SQL Server refuses the same column twice)
        return "ORDER BY " + column + " " + direction + (column.equals("c.customer_id") ? "" : ", c.customer_id DESC") + "\n";
    }

    private static MapSqlParameterSource params(Criteria criteria) {
        MapSqlParameterSource params = new MapSqlParameterSource();
        if (criteria.keyword() != null && !criteria.keyword().isBlank()) {
            params.addValue("keyword", KeywordSearch.pattern(criteria.keyword()));
        }
        if (criteria.status() != null) {
            params.addValue("status", criteria.status().trim().toLowerCase(Locale.ROOT));
        }
        return params;
    }

    private static LocalDateTime toLocal(Timestamp timestamp) {
        return timestamp == null ? null : timestamp.toLocalDateTime();
    }
}
