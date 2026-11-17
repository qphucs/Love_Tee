package com.lovetee.product.dto.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** KPI cards of the admin product page. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductStatisticsResponse {
    private long totalProducts;
    private long activeProducts;
    private long inactiveProducts;
    /** Active variants with total stock 0. */
    private long outOfStockVariants;
    /** Products that can be bought as a pair. */
    private long pairProducts;
}
