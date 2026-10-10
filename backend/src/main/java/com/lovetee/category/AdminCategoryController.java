package com.lovetee.category;

import com.lovetee.category.dto.CategoryDetailResponse;
import com.lovetee.category.dto.CategoryResponse;
import com.lovetee.category.dto.CategoryUpsertRequest;
import com.lovetee.common.dto.StatusUpdateRequest;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Admin category management. No DELETE endpoint: categories are turned off through their status. */
@RestController
@RequestMapping("/api/v1/admin/categories")
@RequiredArgsConstructor
public class AdminCategoryController {

    private final AdminCategoryService adminCategoryService;

    /**
     * keyword: code, name or slug; status: active | inactive; parentId: 0 = top level;
     * sort: code | name | createdAt with ,asc / ,desc. Paging: page (zero-based), size.
     */
    @GetMapping
    public ApiResponse<PageResponse<CategoryResponse>> getCategories(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Integer parentId,
            @RequestParam(required = false) String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminCategoryService.search(keyword, status, parentId, sort, page, size));
    }

    /** Every category (drop-down lists). */
    @GetMapping("/options")
    public ApiResponse<List<CategoryResponse>> getOptions() {
        return ApiResponse.success(adminCategoryService.options());
    }

    @GetMapping("/{categoryId}")
    public ApiResponse<CategoryDetailResponse> getCategory(@PathVariable Integer categoryId) {
        return ApiResponse.success(adminCategoryService.getCategory(categoryId));
    }

    @PostMapping
    public ApiResponse<CategoryResponse> createCategory(@Valid @RequestBody CategoryUpsertRequest request) {
        CategoryResponse category = adminCategoryService.createCategory(request);
        return new ApiResponse<>(true, "Đã thêm danh mục " + category.getCategoryCode(), category);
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
        return new ApiResponse<>(true, request.getIsActive() ? "Đã bật danh mục" : "Đã tắt danh mục", category);
    }
}
