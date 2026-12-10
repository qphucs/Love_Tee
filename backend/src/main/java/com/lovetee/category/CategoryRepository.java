package com.lovetee.category;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;

public interface CategoryRepository extends JpaRepository<Category, Integer>, JpaSpecificationExecutor<Category> {

    List<Category> findByIsActiveTrueOrderByCategoryNameAsc();

    List<Category> findAllByOrderByCategoryNameAsc();

    List<Category> findByParentIdOrderByCategoryNameAsc(Integer parentId);

    long countByParentIdAndIsActiveTrue(Integer parentId);

    long countByParentId(Integer parentId);

    boolean existsBySlug(String slug);

    java.util.Optional<Category> findBySlug(String slug);

    boolean existsBySlugAndCategoryIdNot(String slug, Integer categoryId);

    boolean existsByCategoryNameIgnoreCase(String categoryName);

    boolean existsByCategoryNameIgnoreCaseAndCategoryIdNot(String categoryName, Integer categoryId);
}
