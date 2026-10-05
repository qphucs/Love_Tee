package com.lovetee.category.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Body of POST /admin/categories and PUT /admin/categories/{id}. */
@Data
public class CategoryUpsertRequest {

    @NotBlank(message = "Vui lòng nhập tên danh mục")
    @Size(max = 100, message = "Tên danh mục tối đa 100 ký tự")
    private String categoryName;

    /** Optional: generated from the name when empty. */
    @Size(max = 100, message = "Slug tối đa 100 ký tự")
    @Pattern(regexp = "^$|^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang")
    private String slug;

    /** Optional parent category. */
    private Integer parentId;

    private Boolean isActive;
}
