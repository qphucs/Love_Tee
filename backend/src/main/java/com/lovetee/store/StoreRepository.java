package com.lovetee.store;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface StoreRepository extends JpaRepository<Store, Integer>, JpaSpecificationExecutor<Store> {
    List<Store> findByIsActiveTrue();

    List<Store> findAllByOrderByIsActiveDescStoreNameAsc();

    Optional<Store> findByStoreCode(String storeCode);

    boolean existsByStoreNameIgnoreCase(String storeName);

    boolean existsByStoreNameIgnoreCaseAndStoreIdNot(String storeName, Integer storeId);

    /** Default stock location for the online shop: the active warehouse (exactly one). */
    Optional<Store> findFirstByIsWarehouseTrueAndIsActiveTrueOrderByStoreIdAsc();
}
