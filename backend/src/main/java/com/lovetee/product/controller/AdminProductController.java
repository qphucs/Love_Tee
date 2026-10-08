package com.lovetee.product.controller;

import com.lovetee.common.dto.StatusUpdateRequest;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.product.dto.ProductDetailResponse;
import com.lovetee.product.dto.ProductImageResponse;
import com.lovetee.product.dto.ProductSearchCriteria;
import com.lovetee.product.dto.ProductSummaryResponse;
import com.lovetee.product.dto.ProductVariantResponse;
import com.lovetee.product.dto.admin.*;
import com.lovetee.product.service.AdminProductService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

/**
 * Admin product management (admin only; store staff read products through the POS and stock screens).
 * There is no DELETE endpoint: products, variants and images are hidden through their status.
 */
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminProductController {

    private final AdminProductService adminProductService;

    /**
     * Filters: keyword, categoryId, status (active | inactive), minPrice, maxPrice, size, color, gender,
     * allowCustomization, sort. Paging: page (zero-based), pageSize.
     */
    @GetMapping("/products")
    public ApiResponse<PageResponse<ProductSummaryResponse>> getProducts(
            @ModelAttribute ProductSearchCriteria criteria,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int pageSize) {
        return ApiResponse.success(adminProductService.searchProducts(criteria, page, pageSize));
    }

    @GetMapping("/products/statistics")
    public ApiResponse<ProductStatisticsResponse> getStatistics() {
        return ApiResponse.success(adminProductService.getStatistics());
    }

    @GetMapping("/products/{productId}")
    public ApiResponse<ProductDetailResponse> getProduct(@PathVariable Long productId) {
        return ApiResponse.success(adminProductService.getProduct(productId));
    }

    @PostMapping("/products")
    public ApiResponse<ProductDetailResponse> createProduct(@Valid @RequestBody ProductUpsertRequest request) {
        return new ApiResponse<>(true, "Đã thêm sản phẩm", adminProductService.createProduct(request));
    }

    @PutMapping("/products/{productId}")
    public ApiResponse<ProductDetailResponse> updateProduct(
            @PathVariable Long productId,
            @Valid @RequestBody ProductUpsertRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật sản phẩm", adminProductService.updateProduct(productId, request));
    }

    @PutMapping("/products/{productId}/status")
    public ApiResponse<ProductDetailResponse> updateProductStatus(
            @PathVariable Long productId,
            @Valid @RequestBody StatusUpdateRequest request) {
        ProductDetailResponse product = adminProductService.updateProductStatus(productId, request.getIsActive());
        return new ApiResponse<>(true, request.getIsActive() ? "Đã hiện sản phẩm" : "Đã ẩn sản phẩm", product);
    }

    @PostMapping("/products/{productId}/variants")
    public ApiResponse<ProductVariantResponse> addVariant(
            @PathVariable Long productId,
            @Valid @RequestBody VariantUpsertRequest request) {
        return new ApiResponse<>(true, "Đã thêm biến thể", adminProductService.addVariant(productId, request));
    }

    @PutMapping("/product-variants/{variantId}")
    public ApiResponse<ProductVariantResponse> updateVariant(
            @PathVariable Long variantId,
            @Valid @RequestBody VariantUpsertRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật biến thể", adminProductService.updateVariant(variantId, request));
    }

    @PutMapping("/product-variants/{variantId}/status")
    public ApiResponse<ProductVariantResponse> updateVariantStatus(
            @PathVariable Long variantId,
            @Valid @RequestBody StatusUpdateRequest request) {
        ProductVariantResponse variant = adminProductService.updateVariantStatus(variantId, request.getIsActive());
        return new ApiResponse<>(true, request.getIsActive() ? "Đã mở bán biến thể" : "Đã ngừng bán biến thể", variant);
    }

    @PostMapping("/products/{productId}/images")
    public ApiResponse<ProductImageResponse> addImage(
            @PathVariable Long productId,
            @Valid @RequestBody ProductImageRequest request) {
        return new ApiResponse<>(true, "Đã thêm ảnh", adminProductService.addImage(productId, request));
    }

    @PutMapping("/product-images/{imageId}")
    public ApiResponse<ProductImageResponse> updateImage(
            @PathVariable Long imageId,
            @Valid @RequestBody ProductImageUpdateRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật ảnh", adminProductService.updateImage(imageId, request));
    }

    @PutMapping("/inventories")
    public ApiResponse<ProductVariantResponse> updateInventory(@Valid @RequestBody InventoryUpdateRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật tồn kho", adminProductService.updateInventory(request));
    }
}
