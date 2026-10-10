package com.lovetee.product.repository;

import com.lovetee.product.entity.Product;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ProductRepository extends JpaRepository<Product, Long>, JpaSpecificationExecutor<Product> {

    boolean existsBySlug(String slug);

    boolean existsBySlugAndProductIdNot(String slug, Long productId);

    long countByDeletedAtIsNull();

    long countByIsActiveTrueAndDeletedAtIsNull();

    long countByCategoryIdAndIsActiveTrueAndDeletedAtIsNull(Long categoryId);

    /** Rows of [categoryId, products, products on sale] for products that are not soft-deleted. */
    @Query("""
            SELECT p.categoryId, COUNT(p), SUM(CASE WHEN p.isActive = true THEN 1 ELSE 0 END)
            FROM Product p WHERE p.deletedAt IS NULL GROUP BY p.categoryId
            """)
    List<Object[]> countProductsByCategory();
}
