package com.lovetee.inventory.repository;

import com.lovetee.common.search.KeywordSearch;
import com.lovetee.inventory.dto.StockDtos.StockCounts;
import com.lovetee.inventory.dto.StockDtos.StockRow;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Stock of every SKU of the catalogue (LEFT JOIN: a SKU never stocked shows 0), with the quantity held by online
 * orders waiting for confirmation. Plain SQL because the filters depend on the computed stock and the page needs the
 * total count.
 */
@Repository
@RequiredArgsConstructor
public class StockQuery {

    /** "Sắp hết": 1 to LOW_STOCK units left. 0 is "Hết hàng". */
    public static final int LOW_STOCK = 5;

    public enum Filter { ALL, LOW, OUT }

    /** Search of the stock list. categoryIds: a category and its sub-categories (null = all). */
    public record Criteria(String keyword, Filter filter, Collection<Integer> categoryIds, String sort, boolean activeOnly,
                           boolean excludeGifts) {

        public Criteria(String keyword, Filter filter, Collection<Integer> categoryIds, String sort, boolean activeOnly) {
            this(keyword, filter, categoryIds, sort, activeOnly, false);
        }

        /** What the counter sells: switched on, gift items left out (they only leave with a gift voucher). */
        public static Criteria pos(String keyword) {
            return new Criteria(keyword, Filter.ALL, null, null, true, true);
        }
    }

    private static final String FROM = """
            FROM product_variants v
            JOIN products p ON p.product_id = v.product_id
            LEFT JOIN inventories i ON i.variant_id = v.variant_id
            LEFT JOIN (SELECT d.variant_id, SUM(d.quantity) AS reserved
                       FROM invoice_details d
                       JOIN invoices o ON o.invoice_id = d.invoice_id
                       WHERE o.invoice_channel = 'online' AND o.invoice_status = 'pending' AND d.variant_id IS NOT NULL
                       GROUP BY d.variant_id) r ON r.variant_id = v.variant_id
            WHERE p.deleted_at IS NULL
            """;

    private static final String COLUMNS = """
            SELECT v.variant_id, p.product_id, p.product_code, p.product_name, v.sku, v.size, v.color,
                   COALESCE(v.price_override, p.price_base) AS price, COALESCE(i.stock_quantity, 0) AS stock,
                   COALESCE(r.reserved, 0) AS reserved, i.shelf_location,
                   v.is_active AS variant_active, p.is_active AS product_active, p.is_gift
            """;

    /** sort key (field,direction) -> ORDER BY. Unknown keys fall back to the product name; none = newest first. */
    private static final Map<String, String> SORTS = Map.of(
            "code", "p.product_code",
            "sku", "v.sku",
            "name", "p.product_name",
            "stock", "COALESCE(i.stock_quantity, 0)");

    private static final RowMapper<StockRow> ROW = (rs, n) -> new StockRow(
            rs.getInt("variant_id"), rs.getLong("product_id"), rs.getString("product_code"), rs.getString("product_name"),
            rs.getString("sku"), rs.getString("size"), rs.getString("color"),
            rs.getBigDecimal("price"), rs.getInt("stock"), rs.getInt("reserved"),
            Math.max(0, rs.getInt("stock") - rs.getInt("reserved")), rs.getString("shelf_location"),
            rs.getBoolean("variant_active") && rs.getBoolean("product_active"), rs.getBoolean("is_gift"));

    private final NamedParameterJdbcTemplate jdbc;

    public List<StockRow> search(Criteria criteria, int offset, int limit) {
        MapSqlParameterSource params = params(criteria).addValue("offset", offset).addValue("limit", limit);
        String sql = COLUMNS + FROM + where(criteria) + orderBy(criteria.sort())
                + "OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY\n";
        return jdbc.query(sql, params, ROW);
    }

    public long count(Criteria criteria) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) " + FROM + where(criteria), params(criteria), Long.class);
        return total == null ? 0 : total;
    }

    /** Counts of the whole catalogue for the filter chips (hidden SKUs included, like the list). */
    public StockCounts counts() {
        return jdbc.queryForObject("""
                SELECT COUNT(*) AS total,
                       SUM(CASE WHEN COALESCE(i.stock_quantity, 0) BETWEEN 1 AND :low THEN 1 ELSE 0 END) AS low,
                       SUM(CASE WHEN COALESCE(i.stock_quantity, 0) = 0 THEN 1 ELSE 0 END) AS out_of_stock
                """ + FROM, new MapSqlParameterSource("low", LOW_STOCK),
                (rs, n) -> new StockCounts(rs.getLong("total"), rs.getLong("low"), rs.getLong("out_of_stock")));
    }

    /** Exact SKU (scanner), sellable only. */
    public Optional<StockRow> findByCode(String code) {
        String sql = COLUMNS + FROM + """
                  AND v.is_active = 1 AND p.is_active = 1 AND p.is_gift = 0
                  AND UPPER(v.sku) = :code
                """;
        MapSqlParameterSource params = new MapSqlParameterSource("code", code.trim().toUpperCase(Locale.ROOT));
        return jdbc.query(sql, params, ROW).stream().findFirst();
    }

    /** One SKU (also when it was never stocked). */
    public Optional<StockRow> findOne(int variantId) {
        String sql = COLUMNS + FROM + "  AND v.variant_id = :variantId\n";
        return jdbc.query(sql, new MapSqlParameterSource("variantId", variantId), ROW).stream().findFirst();
    }

    private static String where(Criteria criteria) {
        StringBuilder where = new StringBuilder();
        if (criteria.activeOnly()) {
            where.append("  AND v.is_active = 1 AND p.is_active = 1\n");
        }
        if (criteria.excludeGifts()) {
            where.append("  AND p.is_gift = 0\n");
        }
        if (criteria.keyword() != null && !criteria.keyword().isBlank()) {
            where.append("  AND ").append(KeywordSearch.sqlAnyContains("keyword", "p.product_code", "v.sku", "p.product_name"))
                    .append('\n');
        }
        if (criteria.categoryIds() != null) {
            where.append("  AND p.category_id IN (:categoryIds)\n");
        }
        if (criteria.filter() == Filter.LOW) {
            where.append("  AND COALESCE(i.stock_quantity, 0) BETWEEN 1 AND ").append(LOW_STOCK).append('\n');
        } else if (criteria.filter() == Filter.OUT) {
            where.append("  AND COALESCE(i.stock_quantity, 0) = 0\n");
        }
        return where.toString();
    }

    /**
     * sort = "stock,asc" | "code,desc" ... (a whitelist, never raw SQL from the client). No sort: newest products first
     * (a product just created is the one that needs its first receipt).
     */
    private static String orderBy(String sort) {
        String column = "p.product_id";
        String direction = "DESC";
        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.trim().toLowerCase(Locale.ROOT).split(",");
            column = SORTS.getOrDefault(parts[0], "p.product_name");
            direction = parts.length > 1 && parts[1].equals("desc") ? "DESC" : "ASC";
        }
        // tie-breakers without the sorted column (SQL Server refuses a column twice in ORDER BY)
        String sortColumn = column;
        String tieBreakers = String.join(", ", List.of("p.product_name", "v.size", "v.color", "v.sku").stream()
                .filter(tieBreaker -> !tieBreaker.equals(sortColumn)).toList());
        return "ORDER BY " + column + " " + direction + ", " + tieBreakers + "\n";
    }

    private static MapSqlParameterSource params(Criteria criteria) {
        MapSqlParameterSource params = new MapSqlParameterSource();
        if (criteria.keyword() != null && !criteria.keyword().isBlank()) {
            params.addValue("keyword", likePattern(criteria.keyword()));
        }
        if (criteria.categoryIds() != null) {
            params.addValue("categoryIds", criteria.categoryIds().isEmpty() ? List.of(-1) : criteria.categoryIds());
        }
        return params;
    }

    /** %keyword% with the LIKE wildcards typed by the user taken literally. */
    public static String likePattern(String keyword) {
        return KeywordSearch.pattern(keyword);
    }
}
