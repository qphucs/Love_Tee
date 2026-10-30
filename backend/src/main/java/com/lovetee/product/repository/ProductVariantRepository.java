package com.lovetee.product.repository;

import com.lovetee.product.entity.ProductVariant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ProductVariantRepository extends JpaRepository<ProductVariant, Long> {

    boolean existsBySku(String sku);

    boolean existsBySkuAndVariantIdNot(String sku, Long variantId);

    boolean existsByBarcode(String barcode);

    boolean existsByBarcodeAndVariantIdNot(String barcode, Long variantId);

    /** (size text in lower case, number of active variants of products on sale that use it). */
    @Query(value = """
            SELECT LOWER(LTRIM(RTRIM(v.size))), COUNT(*)
            FROM product_variants v
            JOIN products p ON p.product_id = v.product_id
            WHERE v.is_active = 1 AND p.deleted_at IS NULL
            GROUP BY LOWER(LTRIM(RTRIM(v.size)))
            """, nativeQuery = true)
    List<Object[]> countActiveBySize();

    /** (colour text in lower case, number of active variants of products on sale that use it). */
    @Query(value = """
            SELECT LOWER(LTRIM(RTRIM(v.color))), COUNT(*)
            FROM product_variants v
            JOIN products p ON p.product_id = v.product_id
            WHERE v.is_active = 1 AND p.deleted_at IS NULL
            GROUP BY LOWER(LTRIM(RTRIM(v.color)))
            """, nativeQuery = true)
    List<Object[]> countActiveByColor();

    /** Active variants of non-deleted products with no stock on hand. */
    @Query(value = """
            SELECT COUNT(*)
            FROM product_variants v
            JOIN products p ON p.product_id = v.product_id
            WHERE v.is_active = 1
              AND p.deleted_at IS NULL
              AND COALESCE((SELECT i.stock_quantity FROM inventories i WHERE i.variant_id = v.variant_id), 0) = 0
            """, nativeQuery = true)
    long countActiveVariantsOutOfStock();
}
