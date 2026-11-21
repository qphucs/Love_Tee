package com.lovetee.inventory.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** inventories: the stock of one variant (one shop, one stock for the online shop and the counter). */
@Entity
@Table(name = "inventories")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Inventory {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "inventory_id")
    private Integer inventoryId;

    @Column(name = "variant_id", nullable = false, unique = true)
    private Integer variantId;

    @Column(name = "stock_quantity", nullable = false)
    private Integer stockQuantity;

    @Column(name = "shelf_location", length = 50)
    private String shelfLocation;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
