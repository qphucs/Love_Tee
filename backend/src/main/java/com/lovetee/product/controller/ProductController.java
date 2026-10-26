package com.lovetee.product.controller;

import com.lovetee.category.CategoryService;
import com.lovetee.category.dto.CategoryResponse;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.product.dto.ProductDetailResponse;
import com.lovetee.product.dto.ProductSearchCriteria;
import com.lovetee.product.dto.ProductSummaryResponse;
import com.lovetee.product.service.ProductService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.lovetee.common.apidoc.ApiFlag;

/** Public catalogue endpoints, open to guests. */
@Tag(name = ApiDocGroups.CATALOG, description = ApiDocGroups.CATALOG_DESC)
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class ProductController {

    private final ProductService productService;
    private final CategoryService categoryService;

    @Operation(summary = "Danh mục đang hoạt động",
            description = "Dùng cho menu và bộ lọc của shop.")
    @GetMapping("/categories")
    public ApiResponse<List<CategoryResponse>> getCategories() {
        return ApiResponse.success(categoryService.getActiveCategories());
    }

    /**
     * Filters: keyword, categoryId, minPrice, maxPrice, size (clothing size), color, gender, allowCustomization,
     * sort (newest | price_asc | price_desc | name_asc). Paging: page (zero-based), pageSize.
     */
    @Operation(summary = "Tìm sản phẩm",
            description = "Chỉ sản phẩm đang bán. Lọc danh mục (gồm cả danh mục con), khoảng giá, size, màu, giới tính, cho phép custom. Phân trang bằng page + pageSize (size ở đây là size quần áo).")
    @GetMapping("/products")
    public ApiResponse<PageResponse<ProductSummaryResponse>> getProducts(
            @ModelAttribute ProductSearchCriteria criteria,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int pageSize) {
        return ApiResponse.success(productService.searchProducts(criteria, page, pageSize));
    }

    @Operation(summary = "Chi tiết sản phẩm",
            description = "Biến thể đang bán kèm tồn kho; 404 khi sản phẩm đã ngừng kinh doanh.")
    @GetMapping("/products/{productId}")
    public ApiResponse<ProductDetailResponse> getProduct(@PathVariable Long productId) {
        return ApiResponse.success(productService.getProduct(productId));
    }

    @Operation(summary = "Danh sách combo sản phẩm",
            description = "Chưa có nghiệp vụ combo: luôn trả danh sách rỗng.")
    @ApiFlag("stub")
    @GetMapping("/product-bundles")
    public ApiResponse<Object> getBundles() {
        return ApiResponse.success(List.of());
    }

    @Operation(summary = "Chi tiết combo",
            description = "Chưa có nghiệp vụ combo: luôn trả null.")
    @ApiFlag("stub")
    @GetMapping("/product-bundles/{bundleId}")
    public ApiResponse<Object> getBundle(@PathVariable String bundleId) {
        return ApiResponse.success(null);
    }
}
