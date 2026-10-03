package com.lovetee.store;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "store_inventories")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class StoreInventory {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "inventory_id")
    private Integer inventoryId;

    @Column(name = "store_id")
    private Integer storeId;

    @Column(name = "variant_id")
    private Integer variantId;

    @Column(name = "stock_quantity")
    private Integer stockQuantity;

    @Column(name = "shelf_location")
    private String shelfLocation;
}
