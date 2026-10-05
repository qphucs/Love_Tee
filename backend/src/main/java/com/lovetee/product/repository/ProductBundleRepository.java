package com.lovetee.product.repository;

import com.lovetee.product.entity.ProductBundle;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface ProductBundleRepository extends JpaRepository<ProductBundle, Long> {
}
