package com.lovetee.inventory.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** stock_movements: one row per change of store_inventories.stock_quantity (written in the same transaction). */
@Entity
@Table(name = "stock_movements")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class StockMovement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "movement_id")
    private Integer movementId;

    @Column(name = "store_id", nullable = false)
    private Integer storeId;

    @Column(name = "variant_id", nullable = false)
    private Integer variantId;

    /** Negative when the stock goes down. */
    @Column(name = "change_qty", nullable = false)
    private Integer changeQty;

    @Column(name = "qty_after", nullable = false)
    private Integer qtyAfter;

    /** import | adjust | dispose | discontinue | pos_sale | online_sale | cancel_restore (StockMovementType). */
    @Column(name = "type", nullable = false, length = 20)
    private String type;

    @Column(name = "reason", length = 255)
    private String reason;

    @Column(name = "invoice_id")
    private Integer invoiceId;

    /** The stock document (receipt, stocktake, disposal) this movement is a line of. */
    @Column(name = "document_id")
    private Integer documentId;

    @Column(name = "created_by_account_id", nullable = false)
    private Integer createdByAccountId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;
}
