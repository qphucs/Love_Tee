package com.lovetee.store;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface StoreInventoryRepository extends JpaRepository<StoreInventory, Integer> {

    Optional<StoreInventory> findByStoreIdAndVariantId(Integer storeId, Integer variantId);

    List<StoreInventory> findByVariantIdIn(Collection<Integer> variantIds);

    /** Same row as findByStoreIdAndVariantId, locked until the transaction ends (stock changes). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM StoreInventory i WHERE i.storeId = :storeId AND i.variantId = :variantId")
    Optional<StoreInventory> findForUpdate(@Param("storeId") Integer storeId, @Param("variantId") Integer variantId);

    /** Rows of [variantId, total stock across all stores]. */
    @Query("""
            SELECT i.variantId, COALESCE(SUM(i.stockQuantity), 0)
            FROM StoreInventory i
            WHERE i.variantId IN :variantIds
            GROUP BY i.variantId
            """)
    List<Object[]> sumStockByVariantIds(@Param("variantIds") Collection<Integer> variantIds);
}
