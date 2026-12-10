package com.lovetee.review;

import com.lovetee.review.ReviewDtos.AdminReviewRow;
import com.lovetee.review.ReviewDtos.MyReviewItem;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** SQL of the table reviews (created by the reference script; no JPA entity). */
@Repository
@RequiredArgsConstructor
public class ReviewQuery {

    /** Sizes / colours of a product bought in an invoice: "M / Trắng, L / Đen". */
    private static final String BOUGHT = """
            (SELECT STRING_AGG(x.v, ', ') FROM (
                 SELECT DISTINCT CONCAT(pv.size, ' / ', pv.color) AS v
                 FROM invoice_details d JOIN product_variants pv ON pv.variant_id = d.variant_id
                 WHERE d.invoice_id = r.invoice_id AND pv.product_id = r.product_id) x)
            """;

    private final NamedParameterJdbcTemplate jdbc;

    // ---------------------------------------------------------------- product page

    /** [rating, count] of the visible reviews of a product. */
    public Map<Integer, Long> countByStar(int productId) {
        Map<Integer, Long> counts = new LinkedHashMap<>();
        for (int star = 5; star >= 1; star--) {
            counts.put(star, 0L);
        }
        jdbc.query("""
                SELECT rating, COUNT(*) AS n FROM reviews
                WHERE product_id = :productId AND is_approved = 1 GROUP BY rating
                """, new MapSqlParameterSource("productId", productId),
                rs -> {
                    counts.put(rs.getInt("rating"), rs.getLong("n"));
                });
        return counts;
    }

    public record Row(Integer reviewId, int rating, String comment, String customerName, String bought,
                      LocalDateTime createdAt) {
    }

    /** Visible reviews of a product, newest first; rating null = every star. */
    public List<Row> visible(int productId, Integer rating, int offset, int limit) {
        return jdbc.query("""
                SELECT r.review_id, r.rating, r.comment, c.full_name, r.created_at,
                """ + BOUGHT + """
                       AS bought
                FROM reviews r JOIN customer_profiles c ON c.customer_id = r.customer_id
                WHERE r.product_id = :productId AND r.is_approved = 1 AND (:rating IS NULL OR r.rating = :rating)
                ORDER BY r.created_at DESC, r.review_id DESC
                OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY
                """, new MapSqlParameterSource("productId", productId).addValue("rating", rating)
                        .addValue("offset", offset).addValue("limit", limit),
                (rs, n) -> new Row(rs.getInt("review_id"), rs.getInt("rating"), rs.getString("comment"),
                        rs.getString("full_name"), rs.getString("bought"), toLocal(rs.getTimestamp("created_at"))));
    }

    public long countVisible(int productId, Integer rating) {
        Long total = jdbc.queryForObject("""
                SELECT COUNT(*) FROM reviews
                WHERE product_id = :productId AND is_approved = 1 AND (:rating IS NULL OR rating = :rating)
                """, new MapSqlParameterSource("productId", productId).addValue("rating", rating), Long.class);
        return total == null ? 0 : total;
    }

    // ---------------------------------------------------------------- my invoices

    public record InvoiceOwner(Integer customerId, String status) {
    }

    /** Customer and status of an invoice, empty when it does not exist. */
    public Optional<InvoiceOwner> invoice(int invoiceId) {
        return jdbc.query("SELECT customer_id, invoice_status FROM invoices WHERE invoice_id = :invoiceId",
                new MapSqlParameterSource("invoiceId", invoiceId),
                (rs, n) -> new InvoiceOwner((Integer) rs.getObject("customer_id"), rs.getString("invoice_status")))
                .stream().findFirst();
    }

    /** The products of an invoice (one row each) with the customer's review of it, if any. */
    public List<MyReviewItem> productsOf(int invoiceId, int customerId, boolean canReview) {
        return jdbc.query("""
                SELECT p.product_id, MAX(d.product_name_snapshot) AS product_name,
                       STRING_AGG(CONCAT(pv.size, ' / ', pv.color), ', ') AS bought,
                       MAX(r.review_id) AS review_id, MAX(r.rating) AS rating, MAX(r.comment) AS comment,
                       MAX(CAST(r.is_approved AS INT)) AS approved, MAX(r.created_at) AS created_at
                FROM invoice_details d
                JOIN product_variants pv ON pv.variant_id = d.variant_id
                JOIN products p ON p.product_id = pv.product_id
                LEFT JOIN reviews r ON r.invoice_id = d.invoice_id AND r.product_id = p.product_id AND r.customer_id = :customerId
                WHERE d.invoice_id = :invoiceId AND d.is_gift = 0
                GROUP BY p.product_id
                ORDER BY MIN(d.invoice_detail_id)
                """, new MapSqlParameterSource("invoiceId", invoiceId).addValue("customerId", customerId),
                (rs, n) -> {
                    Integer reviewId = (Integer) rs.getObject("review_id");
                    return new MyReviewItem(rs.getInt("product_id"), rs.getString("product_name"), rs.getString("bought"),
                            canReview, reviewId, (Integer) rs.getObject("rating"), rs.getString("comment"),
                            reviewId == null ? null : rs.getInt("approved") == 0, toLocal(rs.getTimestamp("created_at")));
                });
    }

    /** true when the invoice has a line of the product. */
    public boolean invoiceHasProduct(int invoiceId, int productId) {
        Integer found = jdbc.queryForObject("""
                SELECT COUNT(*) FROM invoice_details d JOIN product_variants pv ON pv.variant_id = d.variant_id
                WHERE d.invoice_id = :invoiceId AND pv.product_id = :productId AND d.is_gift = 0
                """, new MapSqlParameterSource("invoiceId", invoiceId).addValue("productId", productId), Integer.class);
        return found != null && found > 0;
    }

    /** Creates the review, or changes its stars and comment when the customer already reviewed it (visibility kept). */
    public void upsert(int customerId, int invoiceId, int productId, int rating, String comment) {
        MapSqlParameterSource params = new MapSqlParameterSource("customerId", customerId).addValue("invoiceId", invoiceId)
                .addValue("productId", productId).addValue("rating", rating).addValue("comment", comment);
        int updated = jdbc.update("""
                UPDATE reviews SET rating = :rating, comment = :comment
                WHERE customer_id = :customerId AND invoice_id = :invoiceId AND product_id = :productId
                """, params);
        if (updated == 0) {
            // UQ_reviews_customer_invoice_product guards a double click
            jdbc.update("""
                    INSERT INTO reviews (product_id, customer_id, invoice_id, rating, comment, is_approved)
                    VALUES (:productId, :customerId, :invoiceId, :rating, :comment, 1)
                    """, params);
        }
    }

    // ---------------------------------------------------------------- admin

    private static final String ADMIN_WHERE = """
            WHERE (:rating IS NULL OR r.rating = :rating)
              AND (:visible IS NULL OR r.is_approved = :visible)
              AND (:keyword IS NULL OR p.product_name LIKE :keyword OR c.full_name LIKE :keyword
                   OR i.invoice_code LIKE :keyword OR r.comment LIKE :keyword)
            """;
    private static final String ADMIN_FROM = """
            FROM reviews r
            JOIN products p ON p.product_id = r.product_id
            JOIN customer_profiles c ON c.customer_id = r.customer_id
            JOIN invoices i ON i.invoice_id = r.invoice_id
            """;

    private static MapSqlParameterSource adminParams(Integer rating, Boolean visible, String keyword) {
        return new MapSqlParameterSource("rating", rating).addValue("visible", visible)
                .addValue("keyword", keyword == null || keyword.isBlank() ? null : "%" + keyword.trim() + "%");
    }

    public List<AdminReviewRow> adminList(Integer rating, Boolean visible, String keyword, int offset, int limit) {
        return jdbc.query("""
                SELECT r.review_id, r.product_id, p.product_name, r.customer_id, c.full_name, r.invoice_id,
                       i.invoice_code, r.rating, r.comment, r.is_approved, r.created_at
                """ + ADMIN_FROM + ADMIN_WHERE + """
                ORDER BY r.created_at DESC, r.review_id DESC
                OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY
                """, adminParams(rating, visible, keyword).addValue("offset", offset).addValue("limit", limit),
                (rs, n) -> new AdminReviewRow(rs.getInt("review_id"), rs.getInt("product_id"), rs.getString("product_name"),
                        rs.getInt("customer_id"), rs.getString("full_name"), rs.getInt("invoice_id"),
                        rs.getString("invoice_code"), rs.getInt("rating"), rs.getString("comment"),
                        rs.getBoolean("is_approved"), toLocal(rs.getTimestamp("created_at"))));
    }

    public long adminCount(Integer rating, Boolean visible, String keyword) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) " + ADMIN_FROM + ADMIN_WHERE,
                adminParams(rating, visible, keyword), Long.class);
        return total == null ? 0 : total;
    }

    /** Shows or hides a review; false when it does not exist. */
    public boolean setVisible(int reviewId, boolean visible) {
        return jdbc.update("UPDATE reviews SET is_approved = :visible WHERE review_id = :reviewId",
                new MapSqlParameterSource("visible", visible).addValue("reviewId", reviewId)) > 0;
    }

    private static LocalDateTime toLocal(Timestamp timestamp) {
        return timestamp == null ? null : timestamp.toLocalDateTime();
    }
}
