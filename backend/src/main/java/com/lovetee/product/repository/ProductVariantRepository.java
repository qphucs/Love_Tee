package com.lovetee.product.repository;

import com.lovetee.product.entity.ProductVariant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ProductVariantRepository extends JpaRepository<ProductVariant, Long> {

    boolean existsBySku(String sku);

    /** Variants of the gift items that are switched on (stock is checked by the caller). */
    @Query(value = """
            SELECT v.variant_id FROM product_variants v JOIN products p ON p.product_id = v.product_id
            WHERE p.is_gift = 1 AND p.is_active = 1 AND p.deleted_at IS NULL AND v.is_active = 1
            """, nativeQuery = true)
    List<Integer> findActiveGiftVariantIds();

    boolean existsBySkuAndVariantIdNot(String sku, Long variantId);

    boolean existsByColorIgnoreCase(String color);

    /** A renamed colour: the variants keep their SKU and show the new name (they store the colour as text). */
    @Modifying
    @Query(value = """
            UPDATE product_variants SET color = :to
            WHERE LOWER(LTRIM(RTRIM(color))) = LOWER(LTRIM(RTRIM(:from)))
            """, nativeQuery = true)
    int renameColor(@Param("from") String from, @Param("to") String to);

    /** (size text in lower case, number of active variants of products on sale that use it). */
    @Query(value = """
            SELECT LOWER(LTRIM(RTRIM(v.size))), COUNT(*)
            FROM product_variants v
            JOIN products p ON p.product_id = v.product_id
            WHERE v.is_active = 1 AND p.deleted_at IS NULL AND p.is_gift = 0
            GROUP BY LOWER(LTRIM(RTRIM(v.size)))
            """, nativeQuery = true)
    List<Object[]> countActiveBySize();

    /** (colour text in lower case, number of active variants of products on sale that use it). */
    @Query(value = """
            SELECT LOWER(LTRIM(RTRIM(v.color))), COUNT(*)
            FROM product_variants v
            JOIN products p ON p.product_id = v.product_id
            WHERE v.is_active = 1 AND p.deleted_at IS NULL AND p.is_gift = 0
            GROUP BY LOWER(LTRIM(RTRIM(v.color)))
            """, nativeQuery = true)
    List<Object[]> countActiveByColor();

    /** Active variants of non-deleted products with no stock on hand. */
    @Query(value = """
            SELECT COUNT(*)
            FROM product_variants v
            JOIN products p ON p.product_id = v.product_id
            WHERE v.is_active = 1
              AND p.deleted_at IS NULL AND p.is_gift = 0
              AND COALESCE((SELECT i.stock_quantity FROM inventories i WHERE i.variant_id = v.variant_id), 0) = 0
            """, nativeQuery = true)
    long countActiveVariantsOutOfStock();
}
