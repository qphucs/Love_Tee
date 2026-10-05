package com.lovetee.category.dto;

import com.lovetee.category.Category;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CategoryResponse {
    private Integer categoryId;
    private String categoryName;
    private String slug;
    private Integer parentId;
    private Boolean isActive;
    /** Admin only: name of the parent category. */
    private String parentName;
    /** Admin only: number of products (not soft-deleted) in this category. */
    private Long productCount;

    public static CategoryResponse from(Category category) {
        return CategoryResponse.builder()
                .categoryId(category.getCategoryId())
                .categoryName(category.getCategoryName())
                .slug(category.getSlug())
                .parentId(category.getParentId())
                .isActive(category.getIsActive())
                .build();
    }
}
