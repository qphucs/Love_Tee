package com.lovetee.store;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface StoreInventoryRepository extends JpaRepository<StoreInventory, Integer> {

    Optional<StoreInventory> findByStoreIdAndVariantId(Integer storeId, Integer variantId);

    List<StoreInventory> findByVariantIdIn(Collection<Integer> variantIds);

    /** Rows of [variantId, total stock across all stores]. */
    @Query("""
            SELECT i.variantId, COALESCE(SUM(i.stockQuantity), 0)
            FROM StoreInventory i
            WHERE i.variantId IN :variantIds
            GROUP BY i.variantId
            """)
    List<Object[]> sumStockByVariantIds(@Param("variantIds") Collection<Integer> variantIds);
}
