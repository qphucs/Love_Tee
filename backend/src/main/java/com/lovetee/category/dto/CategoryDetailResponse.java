package com.lovetee.category.dto;

import java.util.List;

/** A category with its sub-categories (its products are read with GET /admin/products?categoryId=). */
public record CategoryDetailResponse(CategoryResponse category, List<CategoryResponse> children) {
}
