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

import java.time.LocalDate;
import java.util.List;
import com.lovetee.common.apidoc.ApiDocGroups;
import org.springframework.format.annotation.DateTimeFormat;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** Admin category management. No DELETE endpoint: categories are turned off through their status. */
@Tag(name = ApiDocGroups.ADMIN_CATEGORY, description = ApiDocGroups.ADMIN_CATEGORY_DESC)
@RestController
@RequestMapping("/api/v1/admin/categories")
@RequiredArgsConstructor
public class AdminCategoryController {

    private final AdminCategoryService adminCategoryService;

    /**
     * keyword: code, name or slug; status: active | inactive; parentId: 0 = top level;
     * sort: code | name | createdAt with ,asc / ,desc; empty or tree = each parent followed by its sub-categories.
     * Paging: page (zero-based), size.
     */
    @Operation(summary = "Danh sách danh mục",
            description = "keyword: mã, tên, slug; status: active | inactive; parentId: 0 = danh mục gốc; sort: tree (mặc định: cha rồi tới con) | code | name | createdAt.")
    @GetMapping
    public ApiResponse<PageResponse<CategoryResponse>> getCategories(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Integer parentId,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminCategoryService.search(keyword, status, parentId, sort, fromDate, toDate, page, size));
    }

    /** Every category (drop-down lists). */
    @Operation(summary = "Mọi danh mục (cho danh sách chọn)")
    @GetMapping("/options")
    public ApiResponse<List<CategoryResponse>> getOptions() {
        return ApiResponse.success(adminCategoryService.options());
    }

    @Operation(summary = "Chi tiết danh mục",
            description = "Thông tin, ngày tạo / cập nhật, danh mục con, số sản phẩm.")
    @GetMapping("/{categoryId}")
    public ApiResponse<CategoryDetailResponse> getCategory(@PathVariable Integer categoryId) {
        return ApiResponse.success(adminCategoryService.getCategory(categoryId));
    }

    @Operation(summary = "Thêm danh mục",
            description = "Ảnh bắt buộc. Tên không trùng trong cùng danh mục cha; mã gửi lên bị bỏ qua.")
    @PostMapping
    public ApiResponse<CategoryResponse> createCategory(@Valid @RequestBody CategoryUpsertRequest request) {
        CategoryResponse category = adminCategoryService.createCategory(request);
        return new ApiResponse<>(true, "Đã thêm danh mục " + category.getCategoryCode(), category);
    }

    @Operation(summary = "Sửa danh mục",
            description = "Không chọn chính nó hoặc danh mục con của nó làm cha.")
    @PutMapping("/{categoryId}")
    public ApiResponse<CategoryResponse> updateCategory(
            @PathVariable Integer categoryId,
            @Valid @RequestBody CategoryUpsertRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật danh mục", adminCategoryService.updateCategory(categoryId, request));
    }

    @Operation(summary = "Bật / tắt danh mục",
            description = "409 khi còn sản phẩm đang bán hoặc danh mục con đang hoạt động, hoặc khi bật danh mục con lúc cha đang tắt.")
    @PutMapping("/{categoryId}/status")
    public ApiResponse<CategoryResponse> updateStatus(
            @PathVariable Integer categoryId,
            @Valid @RequestBody StatusUpdateRequest request) {
        CategoryResponse category = adminCategoryService.updateStatus(categoryId, request.getIsActive());
        return new ApiResponse<>(true, request.getIsActive() ? "Đã bật danh mục" : "Đã tắt danh mục", category);
    }
}
