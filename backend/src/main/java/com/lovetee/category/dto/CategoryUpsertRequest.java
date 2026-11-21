package com.lovetee.category.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * Body of POST /admin/categories and PUT /admin/categories/{id}. The code is generated and cannot be sent;
 * the status changes only through PUT /admin/categories/{id}/status (with its rules).
 */
@Data
public class CategoryUpsertRequest {

    @NotBlank(message = "Vui lòng nhập tên danh mục")
    @Size(max = 100, message = "Tên danh mục tối đa 100 ký tự")
    private String categoryName;

    /** Optional: generated from the name when empty. */
    @Size(max = 100, message = "Slug tối đa 100 ký tự")
    @Pattern(regexp = "^$|^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang")
    private String slug;

    /** Optional parent category (not itself nor one of its sub-categories). */
    private Integer parentId;

    /** Uploaded image (/uploads/...) or an http(s) URL. Required to create; empty on update keeps the current one. */
    @Size(max = 500, message = "Đường dẫn ảnh tối đa 500 ký tự")
    @Pattern(regexp = "^$|^(https?://|/uploads/).+", message = "Ảnh phải là ảnh tải lên hoặc đường dẫn http(s)")
    private String imageUrl;
}
