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
    /** Filled by the service: the category and its sub-categories (never read from the request). */
    private java.util.Collection<Integer> categoryIds;
    private BigDecimal minPrice;
    private BigDecimal maxPrice;
    private String size;
    private String color;
    private String gender;
    private Boolean allowCustomization;
    /** Admin only: "active", "inactive" or empty for both. The shop always shows active products. */
    private String status;
    /** Shop collection: "single" (default, every product), "pair" (products also sold as a pair, priced per pair). */
    private String collection;
    /** Filled by the service: the shop clock, for the sale windows (never read from the request). */
    private java.time.LocalDateTime now;
    /** newest (default), price_asc, price_desc, name_asc */
    private String sort;
}
