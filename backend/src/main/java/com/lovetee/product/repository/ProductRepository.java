package com.lovetee.product.repository;

import com.lovetee.product.entity.Product;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProductRepository extends JpaRepository<Product, Long>, JpaSpecificationExecutor<Product> {

    boolean existsBySlug(String slug);

    boolean existsBySlugAndProductIdNot(String slug, Long productId);

    /**
     * Another product with this name: spaces and case do not count, discontinued products do (product_name_key is the
     * column of the unique index UX_products_name_key). excludedId null = any product.
     */
    default Optional<Product> findOtherWithName(String name, Long excludedId) {
        return findIdWithNameExcept(name, excludedId == null ? 0L : excludedId).flatMap(this::findById);
    }

    /** Product ids start at 1: 0 excludes nothing. */
    @Query(value = """
            SELECT TOP 1 CAST(product_id AS BIGINT) FROM products
            WHERE product_name_key = dbo.fn_product_name_key(:name) AND product_id <> :excludedId
            """, nativeQuery = true)
    Optional<Long> findIdWithNameExcept(@Param("name") String name, @Param("excludedId") long excludedId);

    long countByDeletedAtIsNull();

    long countByAllowPairTrueAndDeletedAtIsNull();

    long countByIsActiveTrueAndDeletedAtIsNull();

    long countByCategoryIdAndIsActiveTrueAndDeletedAtIsNull(Long categoryId);

    /** Rows of [categoryId, products, products on sale] for products that are not soft-deleted. */
    @Query("""
            SELECT p.categoryId, COUNT(p), SUM(CASE WHEN p.isActive = true THEN 1 ELSE 0 END)
            FROM Product p WHERE p.deletedAt IS NULL GROUP BY p.categoryId
            """)
    List<Object[]> countProductsByCategory();
}
