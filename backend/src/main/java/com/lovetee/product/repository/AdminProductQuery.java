package com.lovetee.product.repository;

import com.lovetee.common.search.KeywordSearch;
import com.lovetee.product.dto.admin.AdminProductDtos.ProductSaleRow;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Admin product list (plain SQL: filters and sort on available stock of the active variants) and the
 * sales of a product. The search returns the product ids of one page; the service loads the products.
 */
@Repository
@RequiredArgsConstructor
public class AdminProductQuery {

    /** "Sắp hết": total stock from 1 to LOW_STOCK. */
    public static final int LOW_STOCK = 5;

    /**
     * stock: in (> LOW_STOCK) | low (1..LOW_STOCK) | out (0); categoryIds: a category and its sub-categories;
     * sort: createdAt | price | stock | name | code with ,asc / ,desc (default newest first).
     */
    public record Criteria(String keyword, Collection<Integer> categoryIds, String status, String stock,
                           Boolean allowCustomization, String sort) {
    }

    private static final String FROM = """
            FROM products p
            OUTER APPLY (
                SELECT CASE WHEN COALESCE(SUM(i.stock_quantity), 0)
                       - COALESCE((SELECT SUM(d.quantity)
                                   FROM invoice_details d JOIN invoices oi ON oi.invoice_id = d.invoice_id
                                   JOIN product_variants ov ON ov.variant_id = d.variant_id
                                   WHERE ov.product_id = p.product_id AND ov.is_active = 1
                                     AND oi.invoice_channel = 'online' AND oi.invoice_status = 'pending'), 0)
                       - COALESCE((SELECT SUM(r.quantity)
                                   FROM pos_cart_reservations r JOIN product_variants rv ON rv.variant_id = r.variant_id
                                   WHERE rv.product_id = p.product_id AND rv.is_active = 1
                                     AND r.expires_at > SYSDATETIME()), 0) < 0 THEN 0 ELSE
                       COALESCE(SUM(i.stock_quantity), 0)
                       - COALESCE((SELECT SUM(d.quantity)
                                   FROM invoice_details d JOIN invoices oi ON oi.invoice_id = d.invoice_id
                                   JOIN product_variants ov ON ov.variant_id = d.variant_id
                                   WHERE ov.product_id = p.product_id AND ov.is_active = 1
                                     AND oi.invoice_channel = 'online' AND oi.invoice_status = 'pending'), 0)
                       - COALESCE((SELECT SUM(r.quantity)
                                   FROM pos_cart_reservations r JOIN product_variants rv ON rv.variant_id = r.variant_id
                                   WHERE rv.product_id = p.product_id AND rv.is_active = 1
                                     AND r.expires_at > SYSDATETIME()), 0) END AS total_stock
                FROM product_variants v
                JOIN inventories i ON i.variant_id = v.variant_id
                WHERE v.product_id = p.product_id AND v.is_active = 1
            ) s
            WHERE p.deleted_at IS NULL
            """;

    private static final String SALES_FROM = """
            FROM invoice_details d
            JOIN invoices i ON i.invoice_id = d.invoice_id
            JOIN product_variants v ON v.variant_id = d.variant_id
            LEFT JOIN customer_profiles c ON c.customer_id = i.customer_id
            WHERE v.product_id = :productId
            """;

    private static final Map<String, String> SORTS = Map.of(
            "createdat", "p.created_at",
            "price", "p.price_base",
            "stock", "s.total_stock",
            "name", "p.product_name",
            "code", "p.product_id");

    private final NamedParameterJdbcTemplate jdbc;

    public List<Long> searchIds(Criteria criteria, int offset, int limit) {
        String sql = "SELECT p.product_id " + FROM + where(criteria) + orderBy(criteria.sort())
                + "OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY";
        return jdbc.queryForList(sql, params(criteria).addValue("offset", offset).addValue("limit", limit), Long.class);
    }

    public long count(Criteria criteria) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) " + FROM + where(criteria), params(criteria), Long.class);
        return total == null ? 0 : total;
    }

    /** Codes of the online orders not confirmed yet (pending) containing one of these variants. */
    public List<String> pendingInvoiceCodes(Collection<Long> variantIds) {
        if (variantIds.isEmpty()) {
            return List.of();
        }
        return jdbc.queryForList("""
                SELECT DISTINCT i.invoice_code
                FROM invoices i
                JOIN invoice_details d ON d.invoice_id = i.invoice_id
                WHERE i.invoice_status = 'pending' AND i.invoice_channel = 'online' AND d.variant_id IN (:variantIds)
                ORDER BY i.invoice_code
                """, new MapSqlParameterSource("variantIds", variantIds), String.class);
    }

    public List<ProductSaleRow> sales(long productId, int offset, int limit) {
        String sql = """
                SELECT i.invoice_id, i.invoice_code, i.invoice_channel, i.invoice_status, i.payment_status,
                       COALESCE(i.buyer_name, i.receiver_name, c.full_name) AS buyer_name,
                       d.sku_snapshot, d.option_snapshot, d.quantity, d.unit_price, d.line_total, i.created_at
                """ + SALES_FROM + """
                ORDER BY i.created_at DESC, d.invoice_detail_id DESC
                OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY
                """;
        return jdbc.query(sql, new MapSqlParameterSource("productId", productId).addValue("offset", offset)
                        .addValue("limit", limit),
                (rs, n) -> new ProductSaleRow(rs.getLong("invoice_id"), rs.getString("invoice_code"),
                        rs.getString("invoice_channel"), rs.getString("invoice_status"), rs.getString("payment_status"),
                        rs.getString("buyer_name"), rs.getString("sku_snapshot"),
                        rs.getString("option_snapshot"), rs.getInt("quantity"), rs.getBigDecimal("unit_price"),
                        rs.getBigDecimal("line_total"), toLocal(rs.getTimestamp("created_at"))));
    }

    public long countSales(long productId) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) " + SALES_FROM,
                new MapSqlParameterSource("productId", productId), Long.class);
        return total == null ? 0 : total;
    }

    private static String where(Criteria criteria) {
        StringBuilder where = new StringBuilder();
        if (criteria.keyword() != null && !criteria.keyword().isBlank()) {
            // product code, name, slug, or the SKU of one of its variants (no case, no marks)
            where.append("  AND (").append(KeywordSearch.sqlAnyContains("keyword", "p.product_code", "p.product_name", "p.slug"))
                    .append(" OR EXISTS (SELECT 1 FROM product_variants kv WHERE kv.product_id = p.product_id AND ")
                    .append(KeywordSearch.sqlAnyContains("keyword", "kv.sku")).append("))\n");
        }
        if (criteria.categoryIds() != null) {
            where.append("  AND p.category_id IN (:categoryIds)\n");
        }
        if ("active".equalsIgnoreCase(criteria.status())) {
            where.append("  AND p.is_active = 1\n");
        } else if ("inactive".equalsIgnoreCase(criteria.status())) {
            where.append("  AND p.is_active = 0\n");
        }
        if (criteria.stock() != null) {
            switch (criteria.stock().trim().toLowerCase(Locale.ROOT)) {
                case "in" -> where.append("  AND s.total_stock > ").append(LOW_STOCK).append('\n');
                case "low" -> where.append("  AND s.total_stock BETWEEN 1 AND ").append(LOW_STOCK).append('\n');
                case "out" -> where.append("  AND s.total_stock = 0\n");
                default -> {
                    // empty = every product
                }
            }
        }
        if (criteria.allowCustomization() != null) {
            where.append("  AND p.allow_customization = :allowCustomization\n");
        }
        return where.toString();
    }

    private static String orderBy(String sort) {
        String column = "p.created_at";
        String direction = "DESC";
        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.trim().toLowerCase(Locale.ROOT).split(",");
            column = SORTS.getOrDefault(parts[0], column);
            direction = parts.length > 1 && parts[1].equals("asc") ? "ASC" : "DESC";
        }
        // SQL Server refuses the same column twice in ORDER BY
        return "ORDER BY " + column + " " + direction + (column.equals("p.product_id") ? "" : ", p.product_id DESC") + "\n";
    }

    private static MapSqlParameterSource params(Criteria criteria) {
        MapSqlParameterSource params = new MapSqlParameterSource();
        if (criteria.keyword() != null && !criteria.keyword().isBlank()) {
            params.addValue("keyword", KeywordSearch.pattern(criteria.keyword()));
        }
        if (criteria.categoryIds() != null) {
            params.addValue("categoryIds", criteria.categoryIds().isEmpty() ? List.of(-1) : criteria.categoryIds());
        }
        if (criteria.allowCustomization() != null) {
            params.addValue("allowCustomization", criteria.allowCustomization());
        }
        return params;
    }

    private static LocalDateTime toLocal(Timestamp timestamp) {
        return timestamp == null ? null : timestamp.toLocalDateTime();
    }
}
