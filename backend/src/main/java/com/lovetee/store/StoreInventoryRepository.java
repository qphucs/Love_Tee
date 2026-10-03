package com.lovetee.store;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
public interface StoreInventoryRepository extends JpaRepository<StoreInventory, Integer> {
    Optional<StoreInventory> findByStoreIdAndVariantId(Integer storeId, Integer variantId);
}