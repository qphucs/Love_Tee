package com.lovetee.store;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface StoreRepository extends JpaRepository<Store, Integer> {
    List<Store> findByIsActiveTrue();
    Optional<Store> findByStoreCode(String storeCode);

    /** Default stock location for the online shop: the first active warehouse. */
    Optional<Store> findFirstByIsWarehouseTrueAndIsActiveTrueOrderByStoreIdAsc();
}
