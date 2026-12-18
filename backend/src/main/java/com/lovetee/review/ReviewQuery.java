package com.lovetee.review;

import com.lovetee.review.ReviewDtos.AdminReviewRow;
import com.lovetee.review.ReviewDtos.ReviewImage;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** SQL of the tables reviews and review_images (created by the reference script / migration 038; no JPA entity). */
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

    /** The review has at least one image shown on the product page. */
    private static final String HAS_VISIBLE_IMAGE = """
            EXISTS (SELECT 1 FROM review_images ri WHERE ri.review_id = r.review_id AND ri.is_active = 1 AND ri.is_hidden = 0)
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

    /** Visible reviews of a product with at least one visible image. */
    public long countWithImages(int productId) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM reviews r WHERE r.product_id = :productId AND r.is_approved = 1 AND "
                + HAS_VISIBLE_IMAGE, new MapSqlParameterSource("productId", productId), Long.class);
        return total == null ? 0 : total;
    }

    public record Row(Integer reviewId, int rating, String comment, String customerName, String bought,
                      LocalDateTime createdAt, LocalDateTime updatedAt) {
    }

    private static MapSqlParameterSource visibleParams(int productId, Integer rating, boolean withImages) {
        return new MapSqlParameterSource("productId", productId).addValue("rating", rating)
                .addValue("withImages", withImages ? 1 : 0);
    }

    private static final String VISIBLE_WHERE = """
            WHERE r.product_id = :productId AND r.is_approved = 1 AND (:rating IS NULL OR r.rating = :rating)
              AND (:withImages = 0 OR\s""" + HAS_VISIBLE_IMAGE + ")\n";

    /** Visible reviews of a product, newest first; rating null = every star; withImages = only those with images. */
    public List<Row> visible(int productId, Integer rating, boolean withImages, int offset, int limit) {
        return jdbc.query("""
                SELECT r.review_id, r.rating, r.comment, c.full_name, r.created_at, r.updated_at,
                """ + BOUGHT + """
                       AS bought
                FROM reviews r JOIN customer_profiles c ON c.customer_id = r.customer_id
                """ + VISIBLE_WHERE + """
                ORDER BY r.created_at DESC, r.review_id DESC
                OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY
                """, visibleParams(productId, rating, withImages).addValue("offset", offset).addValue("limit", limit),
                (rs, n) -> new Row(rs.getInt("review_id"), rs.getInt("rating"), rs.getString("comment"),
                        rs.getString("full_name"), rs.getString("bought"), toLocal(rs.getTimestamp("created_at")),
                        toLocal(rs.getTimestamp("updated_at"))));
    }

    public long countVisible(int productId, Integer rating, boolean withImages) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM reviews r " + VISIBLE_WHERE,
                visibleParams(productId, rating, withImages), Long.class);
        return total == null ? 0 : total;
    }

    // ---------------------------------------------------------------- images

    /**
     * The images still attached to the reviews (not removed by their author), in display order, per review.
     * includeHidden = false leaves out the images the shop hid (product page).
     */
    public Map<Integer, List<ReviewImage>> images(Collection<Integer> reviewIds, boolean includeHidden) {
        Map<Integer, List<ReviewImage>> byReview = new LinkedHashMap<>();
        if (reviewIds.isEmpty()) {
            return byReview;
        }
        jdbc.query("""
                SELECT image_id, review_id, image_url, is_hidden FROM review_images
                WHERE review_id IN (:ids) AND is_active = 1 AND (:includeHidden = 1 OR is_hidden = 0)
                ORDER BY review_id, display_order, image_id
                """, new MapSqlParameterSource("ids", reviewIds).addValue("includeHidden", includeHidden ? 1 : 0),
                rs -> {
                    byReview.computeIfAbsent(rs.getInt("review_id"), id -> new ArrayList<>())
                            .add(new ReviewImage(rs.getInt("image_id"), rs.getString("image_url"), rs.getBoolean("is_hidden")));
                });
        return byReview;
    }

    /** Ids of the images still attached to a review. */
    public List<Integer> activeImageIds(int reviewId) {
        return jdbc.queryForList("SELECT image_id FROM review_images WHERE review_id = :reviewId AND is_active = 1",
                new MapSqlParameterSource("reviewId", reviewId), Integer.class);
    }

    /** The author removes images of their review (soft delete). */
    public void removeImages(int reviewId, Collection<Integer> imageIds, LocalDateTime now) {
        if (imageIds.isEmpty()) {
            return;
        }
        jdbc.update("""
                UPDATE review_images SET is_active = 0, removed_at = :now
                WHERE review_id = :reviewId AND image_id IN (:ids) AND is_active = 1
                """, new MapSqlParameterSource("reviewId", reviewId).addValue("ids", imageIds).addValue("now", now));
    }

    /** Attaches an image after the existing ones. */
    public void addImage(int reviewId, String url, LocalDateTime now) {
        jdbc.update("""
                INSERT INTO review_images (review_id, image_url, display_order, created_at)
                VALUES (:reviewId, :url,
                        (SELECT COALESCE(MAX(display_order), 0) + 1 FROM review_images WHERE review_id = :reviewId), :now)
                """, new MapSqlParameterSource("reviewId", reviewId).addValue("url", url).addValue("now", now));
    }

    /** The shop hides or shows one image; false when it does not exist or was removed by its author. */
    public boolean setImageHidden(int imageId, boolean hidden, Integer accountId, LocalDateTime now) {
        return jdbc.update("""
                UPDATE review_images
                SET is_hidden = :hidden, hidden_at = CASE WHEN :hidden = 1 THEN :now END,
                    hidden_by_account_id = CASE WHEN :hidden = 1 THEN :accountId END
                WHERE image_id = :imageId AND is_active = 1
                """, new MapSqlParameterSource("hidden", hidden ? 1 : 0).addValue("now", now)
                .addValue("accountId", accountId).addValue("imageId", imageId)) > 0;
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

    /**
     * A product of an invoice (gift lines left out) with the customer's review of it, if any.
     * bought / returned = units bought and units returned at the shop (pos_return_lines).
     */
    public record ProductRow(Integer productId, String productName, String bought, int boughtQuantity,
                             int returnedQuantity, Integer reviewId, Integer rating, String comment, Boolean hidden,
                             LocalDateTime createdAt, LocalDateTime updatedAt) {
    }

    private static final String PRODUCTS_OF = """
            WITH lines AS (
                SELECT pv.product_id, d.invoice_detail_id, d.quantity, d.product_name_snapshot,
                       CONCAT(pv.size, ' / ', pv.color) AS option_text,
                       (SELECT COALESCE(SUM(l.quantity), 0) FROM pos_return_lines l WHERE l.invoice_detail_id = d.invoice_detail_id) AS returned
                FROM invoice_details d JOIN product_variants pv ON pv.variant_id = d.variant_id
                WHERE d.invoice_id = :invoiceId AND d.is_gift = 0
            )
            SELECT x.product_id, x.product_name, x.bought, x.qty, x.returned,
                   r.review_id, r.rating, r.comment, r.is_approved, r.created_at, r.updated_at
            FROM (SELECT product_id, MAX(product_name_snapshot) AS product_name, STRING_AGG(option_text, ', ') AS bought,
                         SUM(quantity) AS qty, SUM(returned) AS returned, MIN(invoice_detail_id) AS first_line
                  FROM lines GROUP BY product_id) x
            LEFT JOIN reviews r ON r.invoice_id = :invoiceId AND r.product_id = x.product_id AND r.customer_id = :customerId
            """;

    /** The products of an invoice (one row each) with the customer's review of it. */
    public List<ProductRow> productsOf(int invoiceId, int customerId) {
        return jdbc.query(PRODUCTS_OF + " ORDER BY x.first_line",
                new MapSqlParameterSource("invoiceId", invoiceId).addValue("customerId", customerId), ReviewQuery::productRow);
    }

    /** One product of an invoice, empty when the invoice has no (non-gift) line of it. */
    public Optional<ProductRow> productOf(int invoiceId, int customerId, int productId) {
        return jdbc.query(PRODUCTS_OF + " WHERE x.product_id = :productId",
                new MapSqlParameterSource("invoiceId", invoiceId).addValue("customerId", customerId)
                        .addValue("productId", productId), ReviewQuery::productRow).stream().findFirst();
    }

    private static ProductRow productRow(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        Integer reviewId = (Integer) rs.getObject("review_id");
        return new ProductRow(rs.getInt("product_id"), rs.getString("product_name"), rs.getString("bought"),
                rs.getInt("qty"), rs.getInt("returned"), reviewId, (Integer) rs.getObject("rating"),
                rs.getString("comment"), reviewId == null ? null : !rs.getBoolean("is_approved"),
                toLocal(rs.getTimestamp("created_at")), toLocal(rs.getTimestamp("updated_at")));
    }

    /** Creates a review (visible) and returns its id; UQ_reviews_customer_invoice_product guards a double click. */
    public int insert(int customerId, int invoiceId, int productId, int rating, String comment, LocalDateTime now) {
        KeyHolder keys = new GeneratedKeyHolder();
        jdbc.update("""
                INSERT INTO reviews (product_id, customer_id, invoice_id, rating, comment, is_approved, created_at)
                VALUES (:productId, :customerId, :invoiceId, :rating, :comment, 1, :now)
                """, new MapSqlParameterSource("customerId", customerId).addValue("invoiceId", invoiceId)
                .addValue("productId", productId).addValue("rating", rating).addValue("comment", comment)
                .addValue("now", now), keys, new String[]{"review_id"});
        return keys.getKey().intValue();
    }

    /** Changes the stars and comment of a review (visibility kept) and records when. */
    public void update(int reviewId, int rating, String comment, LocalDateTime now) {
        jdbc.update("UPDATE reviews SET rating = :rating, comment = :comment, updated_at = :now WHERE review_id = :reviewId",
                new MapSqlParameterSource("reviewId", reviewId).addValue("rating", rating).addValue("comment", comment)
                        .addValue("now", now));
    }

    // ---------------------------------------------------------------- admin

    /**
     * WHERE of the admin list with only the filters in use (a catch-all "(:x IS NULL OR ...)" got a very slow plan
     * from SQL Server once the review images joined in).
     */
    private static String adminWhere(Integer rating, Boolean visible, boolean withImages, String keyword) {
        StringBuilder where = new StringBuilder(" WHERE 1 = 1");
        if (rating != null) {
            where.append(" AND r.rating = :rating");
        }
        if (visible != null) {
            where.append(" AND r.is_approved = :visible");
        }
        if (withImages) {
            where.append(" AND EXISTS (SELECT 1 FROM review_images ri WHERE ri.review_id = r.review_id AND ri.is_active = 1)");
        }
        if (keyword != null && !keyword.isBlank()) {
            where.append(" AND (p.product_name LIKE :keyword OR c.full_name LIKE :keyword OR i.invoice_code LIKE :keyword"
                    + " OR r.comment LIKE :keyword)");
        }
        return where.append('\n').toString();
    }

    private static final String ADMIN_FROM = """
            FROM reviews r
            JOIN products p ON p.product_id = r.product_id
            JOIN customer_profiles c ON c.customer_id = r.customer_id
            JOIN invoices i ON i.invoice_id = r.invoice_id
            """;

    /** FROM of the admin filters: products / customers / invoices are only needed to search their names and codes. */
    private static String adminFrom(String keyword) {
        return keyword == null || keyword.isBlank() ? " FROM reviews r " : ADMIN_FROM;
    }

    private static MapSqlParameterSource adminParams(Integer rating, Boolean visible, String keyword) {
        return new MapSqlParameterSource("rating", rating).addValue("visible", visible)
                .addValue("keyword", keyword == null || keyword.isBlank() ? null : "%" + keyword.trim() + "%");
    }

    /** Admin rows without their images (added by the service). */
    public List<AdminReviewRow> adminList(Integer rating, Boolean visible, boolean withImages, String keyword, int offset, int limit) {
        // the page of ids first, then its rows: sorting the long comments of every review needs a large memory
        // grant that a small SQL Server may make wait for ~25 s
        return jdbc.query("""
                WITH page AS (
                    SELECT r.review_id, r.created_at
                """ + adminFrom(keyword) + adminWhere(rating, visible, withImages, keyword) + """
                    ORDER BY r.created_at DESC, r.review_id DESC
                    OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY
                )
                SELECT r.review_id, r.product_id, p.product_name, r.customer_id, c.full_name, r.invoice_id,
                       i.invoice_code, r.rating, r.comment, r.is_approved, r.created_at, r.updated_at
                FROM page JOIN reviews r ON r.review_id = page.review_id
                JOIN products p ON p.product_id = r.product_id
                JOIN customer_profiles c ON c.customer_id = r.customer_id
                JOIN invoices i ON i.invoice_id = r.invoice_id
                ORDER BY page.created_at DESC, page.review_id DESC
                """, adminParams(rating, visible, keyword).addValue("offset", offset).addValue("limit", limit),
                (rs, n) -> new AdminReviewRow(rs.getInt("review_id"), rs.getInt("product_id"), rs.getString("product_name"),
                        rs.getInt("customer_id"), rs.getString("full_name"), rs.getInt("invoice_id"),
                        rs.getString("invoice_code"), rs.getInt("rating"), rs.getString("comment"),
                        rs.getBoolean("is_approved"), toLocal(rs.getTimestamp("created_at")),
                        toLocal(rs.getTimestamp("updated_at")), List.of()));
    }

    public long adminCount(Integer rating, Boolean visible, boolean withImages, String keyword) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) " + adminFrom(keyword) + adminWhere(rating, visible, withImages, keyword),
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
