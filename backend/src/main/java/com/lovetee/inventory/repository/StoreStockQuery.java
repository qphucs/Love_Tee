package com.lovetee.inventory.repository;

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
 * Stock of one store for every SKU of the catalogue (LEFT JOIN: a SKU the store never had shows 0).
 * Plain SQL because the filters depend on the computed stock and the page needs the total count.
 */
@Repository
@RequiredArgsConstructor
public class StoreStockQuery {

    /** "Sắp hết": 1 to LOW_STOCK units left. 0 is "Hết hàng". */
    public static final int LOW_STOCK = 5;

    public enum Filter { ALL, LOW, OUT }

    /** Search of the stock list. categoryIds: a category and its sub-categories (null = all). */
    public record Criteria(String keyword, Filter filter, Collection<Integer> categoryIds, String sort, boolean activeOnly) {

        public static Criteria pos(String keyword) {
            return new Criteria(keyword, Filter.ALL, null, null, true);
        }
    }

    private static final String FROM = """
            FROM product_variants v
            JOIN products p ON p.product_id = v.product_id
            LEFT JOIN store_inventories i ON i.variant_id = v.variant_id AND i.store_id = :storeId
            WHERE p.deleted_at IS NULL
            """;

    private static final String COLUMNS = """
            SELECT v.variant_id, p.product_id, p.product_code, p.product_name, v.sku, v.barcode, v.size, v.color,
                   COALESCE(v.price_override, p.price_base) AS price, COALESCE(i.stock_quantity, 0) AS stock,
                   i.shelf_location, v.is_active AS variant_active, p.is_active AS product_active
            """;

    /** sort key (field,direction) -> ORDER BY. Unknown keys fall back to the product name. */
    private static final Map<String, String> SORTS = Map.of(
            "code", "p.product_code",
            "sku", "v.sku",
            "name", "p.product_name",
            "stock", "COALESCE(i.stock_quantity, 0)");

    private static final RowMapper<StockRow> ROW = (rs, n) -> new StockRow(
            rs.getInt("variant_id"), rs.getLong("product_id"), rs.getString("product_code"), rs.getString("product_name"),
            rs.getString("sku"), rs.getString("barcode"), rs.getString("size"), rs.getString("color"),
            rs.getBigDecimal("price"), rs.getInt("stock"), rs.getString("shelf_location"),
            rs.getBoolean("variant_active") && rs.getBoolean("product_active"));

    private final NamedParameterJdbcTemplate jdbc;

    public List<StockRow> search(int storeId, Criteria criteria, int offset, int limit) {
        MapSqlParameterSource params = params(storeId, criteria).addValue("offset", offset).addValue("limit", limit);
        String sql = COLUMNS + FROM + where(criteria) + orderBy(criteria.sort())
                + "OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY\n";
        return jdbc.query(sql, params, ROW);
    }

    public long count(int storeId, Criteria criteria) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) " + FROM + where(criteria), params(storeId, criteria), Long.class);
        return total == null ? 0 : total;
    }

    /** Counts of the whole store for the filter chips (hidden SKUs included, like the list). */
    public StockCounts counts(int storeId) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) AS total,
                       SUM(CASE WHEN COALESCE(i.stock_quantity, 0) BETWEEN 1 AND :low THEN 1 ELSE 0 END) AS low,
                       SUM(CASE WHEN COALESCE(i.stock_quantity, 0) = 0 THEN 1 ELSE 0 END) AS out_of_stock
                """ + FROM, new MapSqlParameterSource("storeId", storeId).addValue("low", LOW_STOCK),
                (rs, n) -> new StockCounts(rs.getLong("total"), rs.getLong("low"), rs.getLong("out_of_stock")));
    }

    /** Exact SKU or barcode (scanner), sellable only. */
    public Optional<StockRow> findByCode(int storeId, String code) {
        String sql = COLUMNS + FROM + """
                  AND v.is_active = 1 AND p.is_active = 1
                  AND (UPPER(v.sku) = :code OR v.barcode = :rawCode)
                """;
        MapSqlParameterSource params = new MapSqlParameterSource("storeId", storeId)
                .addValue("code", code.trim().toUpperCase(Locale.ROOT)).addValue("rawCode", code.trim());
        return jdbc.query(sql, params, ROW).stream().findFirst();
    }

    /** One SKU of a store (also when the store never had it). */
    public Optional<StockRow> findOne(int storeId, int variantId) {
        String sql = COLUMNS + FROM + "  AND v.variant_id = :variantId\n";
        return jdbc.query(sql, new MapSqlParameterSource("storeId", storeId).addValue("variantId", variantId), ROW)
                .stream().findFirst();
    }

    private static String where(Criteria criteria) {
        StringBuilder where = new StringBuilder();
        if (criteria.activeOnly()) {
            where.append("  AND v.is_active = 1 AND p.is_active = 1\n");
        }
        if (criteria.keyword() != null && !criteria.keyword().isBlank()) {
            where.append("  AND (p.product_name LIKE :keyword OR p.product_code LIKE :keyword OR v.sku LIKE :keyword")
                    .append(" OR v.barcode LIKE :keyword)\n");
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

    /** sort = "stock,asc" | "code,desc" ... (a whitelist, never raw SQL from the client). */
    private static String orderBy(String sort) {
        String column = "p.product_name";
        String direction = "ASC";
        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.trim().toLowerCase(Locale.ROOT).split(",");
            column = SORTS.getOrDefault(parts[0], column);
            if (parts.length > 1 && parts[1].equals("desc")) {
                direction = "DESC";
            }
        }
        // tie-breakers without the sorted column (SQL Server refuses a column twice in ORDER BY)
        String sortColumn = column;
        String tieBreakers = String.join(", ", List.of("p.product_name", "v.size", "v.color", "v.sku").stream()
                .filter(tieBreaker -> !tieBreaker.equals(sortColumn)).toList());
        return "ORDER BY " + column + " " + direction + ", " + tieBreakers + "\n";
    }

    private static MapSqlParameterSource params(int storeId, Criteria criteria) {
        MapSqlParameterSource params = new MapSqlParameterSource("storeId", storeId);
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
        String escaped = keyword.trim().replace("[", "[[]").replace("%", "[%]").replace("_", "[_]");
        return "%" + escaped + "%";
    }
}
