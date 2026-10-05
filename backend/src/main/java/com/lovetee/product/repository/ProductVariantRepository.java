package com.lovetee.product.repository;

import com.lovetee.product.entity.ProductVariant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

@Repository
public interface ProductVariantRepository extends JpaRepository<ProductVariant, Long> {

    boolean existsBySku(String sku);

    boolean existsBySkuAndVariantIdNot(String sku, Long variantId);

    boolean existsByBarcode(String barcode);

    boolean existsByBarcodeAndVariantIdNot(String barcode, Long variantId);

    /** Active variants of non-deleted products whose total stock over all stores is 0. */
    @Query(value = """
            SELECT COUNT(*)
            FROM product_variants v
            JOIN products p ON p.product_id = v.product_id
            WHERE v.is_active = 1
              AND p.deleted_at IS NULL
              AND COALESCE((SELECT SUM(i.stock_quantity) FROM store_inventories i WHERE i.variant_id = v.variant_id), 0) = 0
            """, nativeQuery = true)
    long countActiveVariantsOutOfStock();
}
