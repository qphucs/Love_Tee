package com.lovetee.product.repository;

import com.lovetee.product.entity.ProductSize;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface ProductSizeRepository extends JpaRepository<ProductSize, Integer> {

    List<ProductSize> findAllByOrderByDisplayOrderAscSizeNameAsc();

    boolean existsBySizeNameIgnoreCase(String sizeName);

    @Query("select coalesce(max(s.displayOrder), 0) from ProductSize s")
    int maxDisplayOrder();
}
