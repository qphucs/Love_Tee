package com.lovetee.product.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Stock of one variant in one store (store_inventories row). */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class InventoryResponse {
    private Integer inventoryId;
    private Integer storeId;
    private String storeName;
    private Integer stockQuantity;
    private String shelfLocation;
}
