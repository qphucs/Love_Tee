package com.lovetee.inventory.repository;

import com.lovetee.common.search.KeywordSearch;
import com.lovetee.inventory.dto.StockDtos.ReportRow;
import com.lovetee.inventory.dto.StockDtos.ReportTotals;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;

/**
 * "Xuất nhập tồn" of a period, from the stock ledger (stock_movements): for every SKU the stock before the period, what
 * came in, what went out and the stock at the end. The ledger is complete (stock_quantity = SUM(change_qty), see
 * database/checks/stock_invariant.sql), so the opening stock is the sum of every change before the first day and
 * opening + in - out + adjustment = closing always holds. Plain SQL: one aggregate per SKU, filters and a page.
 */
@Repository
@RequiredArgsConstructor
public class StockReportQuery {

    /** Period = whole days from fromDate to toDate (both included). categoryIds: a category and its sub-categories. */
    public record Criteria(LocalDate fromDate, LocalDate toDate, String keyword, Collection<Integer> categoryIds,
                           boolean includeEmpty) {
    }

    /** One row per SKU that has a movement before the end of the period. */
    private static final String AGGREGATE = """
            WITH agg AS (
                SELECT m.variant_id,
                       SUM(CASE WHEN m.created_at < :fromTime THEN m.change_qty ELSE 0 END) AS opening,
                       SUM(CASE WHEN m.created_at >= :fromTime AND m.type = 'import' THEN m.change_qty ELSE 0 END) AS received,
                       SUM(CASE WHEN m.created_at >= :fromTime AND m.type IN ('cancel_restore', 'pos_return') THEN m.change_qty ELSE 0 END) AS returned,
                       -SUM(CASE WHEN m.created_at >= :fromTime AND m.type IN ('pos_sale', 'online_sale') THEN m.change_qty ELSE 0 END) AS sold,
                       -SUM(CASE WHEN m.created_at >= :fromTime AND m.type IN ('dispose', 'export', 'discontinue') THEN m.change_qty ELSE 0 END) AS other_out,
                       SUM(CASE WHEN m.created_at >= :fromTime AND m.type = 'adjust' THEN m.change_qty ELSE 0 END) AS adjustment,
                       SUM(m.change_qty) AS closing,
                       SUM(CASE WHEN m.created_at >= :fromTime THEN 1 ELSE 0 END) AS moves
                FROM stock_movements m
                WHERE m.created_at < :toTime
                GROUP BY m.variant_id
            )
            """;

    private static final String FROM = """
            FROM product_variants v
            JOIN products p ON p.product_id = v.product_id
            LEFT JOIN agg a ON a.variant_id = v.variant_id
            WHERE p.deleted_at IS NULL
            """;

    private static final String COLUMNS = """
            SELECT v.variant_id, p.product_id, p.product_code, p.product_name, v.sku, v.size, v.color,
                   COALESCE(a.opening, 0) AS opening, COALESCE(a.received, 0) AS received,
                   COALESCE(a.returned, 0) AS returned, COALESCE(a.sold, 0) AS sold,
                   COALESCE(a.other_out, 0) AS other_out, COALESCE(a.adjustment, 0) AS adjustment,
                   COALESCE(a.closing, 0) AS closing
            """;

    private static final RowMapper<ReportRow> ROW = (rs, n) -> new ReportRow(
            rs.getInt("variant_id"), rs.getLong("product_id"), rs.getString("product_code"), rs.getString("product_name"),
            rs.getString("sku"), rs.getString("size"), rs.getString("color"), rs.getInt("opening"), rs.getInt("received"),
            rs.getInt("returned"), rs.getInt("sold"), rs.getInt("other_out"), rs.getInt("adjustment"), rs.getInt("closing"));

    private final NamedParameterJdbcTemplate jdbc;

    public List<ReportRow> search(Criteria criteria, int offset, int limit) {
        MapSqlParameterSource params = params(criteria).addValue("offset", offset).addValue("limit", limit);
        String sql = AGGREGATE + COLUMNS + FROM + where(criteria)
                + "ORDER BY p.product_code, v.size, v.color, v.sku\nOFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY\n";
        return jdbc.query(sql, params, ROW);
    }

    /** Totals of every filtered SKU (the page shows a part of them). */
    public ReportTotals totals(Criteria criteria) {
        String sql = AGGREGATE + """
                SELECT COUNT(*) AS sku_count,
                       COALESCE(SUM(COALESCE(a.opening, 0)), 0) AS opening,
                       COALESCE(SUM(COALESCE(a.received, 0)), 0) AS received,
                       COALESCE(SUM(COALESCE(a.returned, 0)), 0) AS returned,
                       COALESCE(SUM(COALESCE(a.sold, 0)), 0) AS sold,
                       COALESCE(SUM(COALESCE(a.other_out, 0)), 0) AS other_out,
                       COALESCE(SUM(COALESCE(a.adjustment, 0)), 0) AS adjustment,
                       COALESCE(SUM(COALESCE(a.closing, 0)), 0) AS closing
                """ + FROM + where(criteria);
        return jdbc.queryForObject(sql, params(criteria), (rs, n) -> new ReportTotals(rs.getLong("sku_count"),
                rs.getLong("opening"), rs.getLong("received"), rs.getLong("returned"), rs.getLong("sold"),
                rs.getLong("other_out"), rs.getLong("adjustment"), rs.getLong("closing")));
    }

    private static String where(Criteria criteria) {
        StringBuilder where = new StringBuilder();
        // by default only the SKUs that matter in the period: some stock before, a movement, or some stock at the end
        where.append("  AND (:includeEmpty = 1 OR COALESCE(a.opening, 0) <> 0 OR COALESCE(a.moves, 0) > 0 OR COALESCE(a.closing, 0) <> 0)\n");
        if (criteria.keyword() != null && !criteria.keyword().isBlank()) {
            where.append("  AND ").append(KeywordSearch.sqlAnyContains("keyword", "p.product_code", "v.sku", "p.product_name", "v.barcode"))
                    .append('\n');
        }
        if (criteria.categoryIds() != null) {
            where.append("  AND p.category_id IN (:categoryIds)\n");
        }
        return where.toString();
    }

    private static MapSqlParameterSource params(Criteria criteria) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("fromTime", Timestamp.valueOf(criteria.fromDate().atStartOfDay()))
                .addValue("toTime", Timestamp.valueOf(criteria.toDate().plusDays(1).atStartOfDay()))
                .addValue("includeEmpty", criteria.includeEmpty() ? 1 : 0);
        if (criteria.keyword() != null && !criteria.keyword().isBlank()) {
            params.addValue("keyword", StockQuery.likePattern(criteria.keyword()));
        }
        if (criteria.categoryIds() != null) {
            params.addValue("categoryIds", criteria.categoryIds().isEmpty() ? List.of(-1) : criteria.categoryIds());
        }
        return params;
    }
}
