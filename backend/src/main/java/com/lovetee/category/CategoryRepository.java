package com.lovetee.category;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CategoryRepository extends JpaRepository<Category, Integer> {

    List<Category> findByIsActiveTrueOrderByCategoryNameAsc();

    List<Category> findAllByOrderByCategoryNameAsc();

    boolean existsBySlug(String slug);

    boolean existsBySlugAndCategoryIdNot(String slug, Integer categoryId);

    boolean existsByCategoryNameIgnoreCase(String categoryName);

    boolean existsByCategoryNameIgnoreCaseAndCategoryIdNot(String categoryName, Integer categoryId);
}
