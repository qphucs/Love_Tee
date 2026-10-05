package com.lovetee.category;

import com.lovetee.category.dto.CategoryResponse;
import com.lovetee.category.dto.CategoryUpsertRequest;
import com.lovetee.common.dto.StatusUpdateRequest;
import com.lovetee.common.response.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Admin category management. No DELETE endpoint: categories are hidden through their status. */
@RestController
@RequestMapping("/api/v1/admin/categories")
@RequiredArgsConstructor
public class AdminCategoryController {

    private final AdminCategoryService adminCategoryService;

    /** keyword: name or slug; status: active | inactive (empty = all). */
    @GetMapping
    public ApiResponse<List<CategoryResponse>> getCategories(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status) {
        return ApiResponse.success(adminCategoryService.getCategories(keyword, status));
    }

    @GetMapping("/{categoryId}")
    public ApiResponse<CategoryResponse> getCategory(@PathVariable Integer categoryId) {
        return ApiResponse.success(adminCategoryService.getCategory(categoryId));
    }

    @PostMapping
    public ApiResponse<CategoryResponse> createCategory(@Valid @RequestBody CategoryUpsertRequest request) {
        return new ApiResponse<>(true, "Đã thêm danh mục", adminCategoryService.createCategory(request));
    }

    @PutMapping("/{categoryId}")
    public ApiResponse<CategoryResponse> updateCategory(
            @PathVariable Integer categoryId,
            @Valid @RequestBody CategoryUpsertRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật danh mục", adminCategoryService.updateCategory(categoryId, request));
    }

    @PutMapping("/{categoryId}/status")
    public ApiResponse<CategoryResponse> updateStatus(
            @PathVariable Integer categoryId,
            @Valid @RequestBody StatusUpdateRequest request) {
        CategoryResponse category = adminCategoryService.updateStatus(categoryId, request.getIsActive());
        return new ApiResponse<>(true, request.getIsActive() ? "Đã hiện danh mục" : "Đã ẩn danh mục", category);
    }
}
