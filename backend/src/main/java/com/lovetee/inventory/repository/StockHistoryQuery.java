package com.lovetee.inventory.repository;

import com.lovetee.common.search.KeywordSearch;
import com.lovetee.inventory.entity.StockDocumentType;
import com.lovetee.inventory.entity.StockMovementType;
import com.lovetee.inventory.dto.StockDtos.DocumentLine;
import com.lovetee.inventory.dto.StockDtos.DocumentSummary;
import com.lovetee.inventory.dto.StockDtos.MovementRow;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/** Stock history and stock documents over stores (plain SQL: joins, filters and total count of one page). */
@Repository
@RequiredArgsConstructor
public class StockHistoryQuery {

    /** Pseudo type of the history filter: stocktakes that lowered the stock ("Điều chỉnh giảm"). */
    public static final String ADJUST_DOWN = "adjust_down";

    /** Filters of the history. storeId null = every store (admin). Dates are inclusive days. */
    public record MovementCriteria(Integer storeId, Integer variantId, Long productId, String keyword, String type,
                                   LocalDate fromDate, LocalDate toDate, Integer actorId) {
    }

    public record DocumentCriteria(Integer storeId, String type, String keyword, LocalDate fromDate, LocalDate toDate,
                                   Integer actorId) {
    }

    private static final String MOVEMENT_FROM = """
            FROM stock_movements m
            JOIN stores s ON s.store_id = m.store_id
            JOIN product_variants v ON v.variant_id = m.variant_id
            JOIN products p ON p.product_id = v.product_id
            LEFT JOIN invoices inv ON inv.invoice_id = m.invoice_id
            LEFT JOIN stock_documents d ON d.document_id = m.document_id
            WHERE 1 = 1
            """;

    private static final RowMapper<MovementRow> MOVEMENT = (rs, n) -> new MovementRow(
            rs.getInt("movement_id"), toLocal(rs.getTimestamp("created_at")), rs.getString("type"),
            StockMovementType.fromCode(rs.getString("type")).map(StockMovementType::getLabel).orElse(rs.getString("type")),
            rs.getInt("change_qty"), rs.getInt("qty_after"), rs.getString("reason"),
            rs.getInt("store_id"), rs.getString("store_code"), rs.getString("store_name"),
            rs.getInt("variant_id"), rs.getString("sku"), rs.getString("size"), rs.getString("color"),
            rs.getLong("product_id"), rs.getString("product_code"), rs.getString("product_name"),
            (Integer) rs.getObject("invoice_id"), rs.getString("invoice_code"),
            (Integer) rs.getObject("document_id"), rs.getString("document_code"),
            rs.getInt("created_by_account_id"), null);

    private static final String DOCUMENT_SELECT = """
            SELECT d.document_id, d.document_code, d.document_type, d.store_id, s.store_code, s.store_name,
                   d.supplier_name, d.note, d.created_by_account_id, d.created_at,
                   (SELECT COUNT(*) FROM stock_movements m WHERE m.document_id = d.document_id) AS line_count,
                   (SELECT COALESCE(SUM(ABS(m.change_qty)), 0) FROM stock_movements m
                    WHERE m.document_id = d.document_id) AS total_quantity
            """;

    private static final String DOCUMENT_FROM = """
            FROM stock_documents d
            JOIN stores s ON s.store_id = d.store_id
            WHERE 1 = 1
            """;

    private static final RowMapper<DocumentSummary> DOCUMENT = (rs, n) -> new DocumentSummary(
            rs.getInt("document_id"), rs.getString("document_code"), rs.getString("document_type"),
            StockDocumentType.fromCode(rs.getString("document_type")).map(StockDocumentType::getLabel)
                    .orElse(rs.getString("document_type")),
            rs.getInt("store_id"), rs.getString("store_code"), rs.getString("store_name"),
            rs.getString("supplier_name"), rs.getString("note"), rs.getInt("line_count"), rs.getInt("total_quantity"),
            rs.getInt("created_by_account_id"), null, toLocal(rs.getTimestamp("created_at")));

    private final NamedParameterJdbcTemplate jdbc;

    // ---------------------------------------------------------------- movements

    public List<MovementRow> searchMovements(MovementCriteria criteria, int offset, int limit) {
        MapSqlParameterSource params = movementParams(criteria).addValue("offset", offset).addValue("limit", limit);
        String sql = """
                SELECT m.movement_id, m.created_at, m.type, m.change_qty, m.qty_after, m.reason,
                       m.store_id, s.store_code, s.store_name, m.variant_id, v.sku, v.size, v.color,
                       p.product_id, p.product_code, p.product_name, m.invoice_id, inv.invoice_code,
                       m.document_id, d.document_code, m.created_by_account_id
                """ + MOVEMENT_FROM + movementWhere(criteria) + """
                ORDER BY m.created_at DESC, m.movement_id DESC
                OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY
                """;
        return jdbc.query(sql, params, MOVEMENT);
    }

    public long countMovements(MovementCriteria criteria) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) " + MOVEMENT_FROM + movementWhere(criteria),
                movementParams(criteria), Long.class);
        return total == null ? 0 : total;
    }

    /** Accounts that changed stock (in one store, or everywhere when storeId is null). */
    public List<Integer> actorIds(Integer storeId) {
        String sql = "SELECT DISTINCT created_by_account_id FROM stock_movements"
                + (storeId == null ? "" : " WHERE store_id = :storeId");
        return jdbc.queryForList(sql, new MapSqlParameterSource("storeId", storeId), Integer.class);
    }

    private static String movementWhere(MovementCriteria criteria) {
        StringBuilder where = new StringBuilder();
        if (criteria.storeId() != null) {
            where.append("  AND m.store_id = :storeId\n");
        }
        if (criteria.variantId() != null) {
            where.append("  AND m.variant_id = :variantId\n");
        }
        if (criteria.productId() != null) {
            where.append("  AND p.product_id = :productId\n");
        }
        if (hasText(criteria.keyword())) {
            where.append("  AND ").append(KeywordSearch.sqlAnyContains("keyword",
                    "v.sku", "p.product_code", "p.product_name", "d.document_code", "inv.invoice_code")).append('\n');
        }
        if (ADJUST_DOWN.equals(criteria.type())) {
            where.append("  AND m.type = 'adjust' AND m.change_qty < 0\n");
        } else if (hasText(criteria.type())) {
            where.append("  AND m.type = :type\n");
        }
        appendDates(where, "m.created_at", criteria.fromDate(), criteria.toDate());
        if (criteria.actorId() != null) {
            where.append("  AND m.created_by_account_id = :actorId\n");
        }
        return where.toString();
    }

    private static MapSqlParameterSource movementParams(MovementCriteria criteria) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("storeId", criteria.storeId())
                .addValue("variantId", criteria.variantId())
                .addValue("productId", criteria.productId())
                .addValue("type", hasText(criteria.type()) ? criteria.type().trim() : null)
                .addValue("actorId", criteria.actorId());
        addDates(params, criteria.fromDate(), criteria.toDate());
        if (hasText(criteria.keyword())) {
            params.addValue("keyword", StoreStockQuery.likePattern(criteria.keyword()));
        }
        return params;
    }

    // ---------------------------------------------------------------- documents

    public List<DocumentSummary> searchDocuments(DocumentCriteria criteria, int offset, int limit) {
        MapSqlParameterSource params = documentParams(criteria).addValue("offset", offset).addValue("limit", limit);
        String sql = DOCUMENT_SELECT + DOCUMENT_FROM + documentWhere(criteria) + """
                ORDER BY d.created_at DESC, d.document_id DESC
                OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY
                """;
        return jdbc.query(sql, params, DOCUMENT);
    }

    public long countDocuments(DocumentCriteria criteria) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) " + DOCUMENT_FROM + documentWhere(criteria),
                documentParams(criteria), Long.class);
        return total == null ? 0 : total;
    }

    public Optional<DocumentSummary> findDocument(int documentId) {
        return jdbc.query(DOCUMENT_SELECT + DOCUMENT_FROM + "  AND d.document_id = :documentId\n",
                new MapSqlParameterSource("documentId", documentId), DOCUMENT).stream().findFirst();
    }

    public List<DocumentLine> documentLines(int documentId) {
        String sql = """
                SELECT m.movement_id, m.variant_id, v.sku, p.product_id, p.product_code, p.product_name, v.size, v.color,
                       m.change_qty, m.qty_after
                FROM stock_movements m
                JOIN product_variants v ON v.variant_id = m.variant_id
                JOIN products p ON p.product_id = v.product_id
                WHERE m.document_id = :documentId
                ORDER BY m.movement_id
                """;
        return jdbc.query(sql, new MapSqlParameterSource("documentId", documentId), (rs, n) -> new DocumentLine(
                rs.getInt("movement_id"), rs.getInt("variant_id"), rs.getString("sku"), rs.getLong("product_id"),
                rs.getString("product_code"), rs.getString("product_name"), rs.getString("size"), rs.getString("color"),
                rs.getInt("qty_after") - rs.getInt("change_qty"), rs.getInt("change_qty"), rs.getInt("qty_after")));
    }

    private static String documentWhere(DocumentCriteria criteria) {
        StringBuilder where = new StringBuilder();
        if (criteria.storeId() != null) {
            where.append("  AND d.store_id = :storeId\n");
        }
        if (hasText(criteria.type())) {
            where.append("  AND d.document_type = :type\n");
        }
        if (hasText(criteria.keyword())) {
            where.append("  AND ").append(KeywordSearch.sqlAnyContains("keyword", "d.document_code", "d.supplier_name", "d.note"))
                    .append('\n');
        }
        appendDates(where, "d.created_at", criteria.fromDate(), criteria.toDate());
        if (criteria.actorId() != null) {
            where.append("  AND d.created_by_account_id = :actorId\n");
        }
        return where.toString();
    }

    private static MapSqlParameterSource documentParams(DocumentCriteria criteria) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("storeId", criteria.storeId())
                .addValue("type", hasText(criteria.type()) ? criteria.type().trim() : null)
                .addValue("actorId", criteria.actorId());
        addDates(params, criteria.fromDate(), criteria.toDate());
        if (hasText(criteria.keyword())) {
            params.addValue("keyword", StoreStockQuery.likePattern(criteria.keyword()));
        }
        return params;
    }

    // ---------------------------------------------------------------- helpers

    private static void appendDates(StringBuilder where, String column, LocalDate from, LocalDate to) {
        if (from != null) {
            where.append("  AND ").append(column).append(" >= :fromTime\n");
        }
        if (to != null) {
            where.append("  AND ").append(column).append(" < :toTime\n");
        }
    }

    private static void addDates(MapSqlParameterSource params, LocalDate from, LocalDate to) {
        params.addValue("fromTime", from == null ? null : Timestamp.valueOf(from.atStartOfDay()));
        params.addValue("toTime", to == null ? null : Timestamp.valueOf(to.plusDays(1).atStartOfDay()));
    }

    private static LocalDateTime toLocal(Timestamp timestamp) {
        return timestamp == null ? null : timestamp.toLocalDateTime();
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
