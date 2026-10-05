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

/** Public catalogue endpoints, open to guests. */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class ProductController {

    private final ProductService productService;
    private final CategoryService categoryService;

    @GetMapping("/categories")
    public ApiResponse<List<CategoryResponse>> getCategories() {
        return ApiResponse.success(categoryService.getActiveCategories());
    }

    /**
     * Filters: keyword, categoryId, minPrice, maxPrice, size (clothing size), color, gender, allowCustomization,
     * sort (newest | price_asc | price_desc | name_asc). Paging: page (zero-based), pageSize.
     */
    @GetMapping("/products")
    public ApiResponse<PageResponse<ProductSummaryResponse>> getProducts(
            @ModelAttribute ProductSearchCriteria criteria,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int pageSize) {
        return ApiResponse.success(productService.searchProducts(criteria, page, pageSize));
    }

    @GetMapping("/products/{productId}")
    public ApiResponse<ProductDetailResponse> getProduct(@PathVariable Long productId) {
        return ApiResponse.success(productService.getProduct(productId));
    }

    @GetMapping("/product-bundles")
    public ApiResponse<Object> getBundles() {
        return ApiResponse.success(List.of());
    }

    @GetMapping("/product-bundles/{bundleId}")
    public ApiResponse<Object> getBundle(@PathVariable String bundleId) {
        return ApiResponse.success(null);
    }
}
