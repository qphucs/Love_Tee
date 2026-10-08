package com.lovetee.inventory.repository;

import com.lovetee.inventory.entity.StockMovement;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface StockMovementRepository extends JpaRepository<StockMovement, Integer> {

    /** History of one SKU in one store, newest first. */
    Page<StockMovement> findByStoreIdAndVariantIdOrderByCreatedAtDescMovementIdDesc(Integer storeId, Integer variantId,
                                                                                   Pageable pageable);

    /** Every movement of an invoice (its sale, and its restore when it was cancelled). */
    List<StockMovement> findByInvoiceIdOrderByMovementIdAsc(Integer invoiceId);
}
