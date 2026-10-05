package com.lovetee.product.dto;

import lombok.Data;

import java.math.BigDecimal;

/**
 * Filters of GET /products and GET /admin/products.
 * "size" is the clothing size; paging uses the separate page / pageSize parameters.
 */
@Data
public class ProductSearchCriteria {
    private String keyword;
    private Integer categoryId;
    private BigDecimal minPrice;
    private BigDecimal maxPrice;
    private String size;
    private String color;
    private String gender;
    private Boolean allowCustomization;
    /** Admin only: "active", "inactive" or empty for both. The shop always shows active products. */
    private String status;
    /** newest (default), price_asc, price_desc, name_asc */
    private String sort;
}
