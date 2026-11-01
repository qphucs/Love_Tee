package com.lovetee.product.repository;

import com.lovetee.product.entity.ProductColor;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface ProductColorRepository extends JpaRepository<ProductColor, Integer> {

    List<ProductColor> findAllByOrderByDisplayOrderAscColorNameAsc();

    boolean existsByColorNameIgnoreCase(String colorName);

    Optional<ProductColor> findFirstByColorNameIgnoreCase(String colorName);

    @Query("select coalesce(max(c.displayOrder), 0) from ProductColor c")
    int maxDisplayOrder();
}
