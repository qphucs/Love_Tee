package com.lovetee.inventory.repository;

import com.lovetee.inventory.entity.Inventory;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface InventoryRepository extends JpaRepository<Inventory, Integer> {

    Optional<Inventory> findByVariantId(Integer variantId);

    List<Inventory> findByVariantIdIn(Collection<Integer> variantIds);

    /** Same row as findByVariantId, locked until the transaction ends (stock changes, online orders). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM Inventory i WHERE i.variantId = :variantId")
    Optional<Inventory> findForUpdate(@Param("variantId") Integer variantId);

    /**
     * Rows of [variant_id, quantity] held by online orders waiting for confirmation and active POS carts.
     */
    @Query(value = """
            SELECT held.variant_id, SUM(held.quantity)
            FROM (
                SELECT d.variant_id, d.quantity
                FROM invoice_details d
                JOIN invoices i ON i.invoice_id = d.invoice_id
                WHERE i.invoice_channel = 'online' AND i.invoice_status = 'pending' AND d.variant_id IN (:variantIds)
                UNION ALL
                SELECT r.variant_id, r.quantity
                FROM pos_cart_reservations r
                WHERE r.expires_at > SYSDATETIME() AND r.variant_id IN (:variantIds)
            ) held
            GROUP BY held.variant_id
            """, nativeQuery = true)
    List<Object[]> reservedByVariantIds(@Param("variantIds") Collection<Integer> variantIds);
}
