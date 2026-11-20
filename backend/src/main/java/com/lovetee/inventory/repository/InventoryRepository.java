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
     * Rows of [variant_id, quantity] held by online orders waiting for confirmation (invoice pending): their stock
     * is taken only when the shop confirms them, until then it is not sellable to other customers.
     */
    @Query(value = """
            SELECT h.variant_id, SUM(h.quantity) FROM (
                SELECT d.variant_id, d.quantity FROM invoice_details d JOIN invoices i ON i.invoice_id=d.invoice_id
                WHERE i.invoice_channel='online' AND i.invoice_status='pending' AND d.variant_id IN (:variantIds)
                UNION ALL SELECT ci.variant_id,ci.quantity FROM pos_cart_items ci JOIN pos_carts c ON c.account_id=ci.account_id AND c.cart_id=ci.cart_id
                    WHERE c.paid=0 AND c.expires_at>SYSUTCDATETIME() AND ci.variant_id IN (:variantIds)
            ) h GROUP BY h.variant_id
            """, nativeQuery = true)
    List<Object[]> reservedByVariantIds(@Param("variantIds") Collection<Integer> variantIds);
}
