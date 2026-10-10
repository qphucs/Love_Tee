package com.lovetee.product.controller;

import com.lovetee.common.dto.StatusUpdateRequest;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.product.dto.ProductDetailResponse;
import com.lovetee.product.dto.ProductImageResponse;
import com.lovetee.product.dto.ProductSummaryResponse;
import com.lovetee.product.dto.ProductVariantResponse;
import com.lovetee.product.dto.admin.*;
import com.lovetee.product.dto.admin.AdminProductDtos.DiscontinueCheck;
import com.lovetee.product.dto.admin.AdminProductDtos.ProductSaleRow;
import com.lovetee.product.dto.admin.AdminProductDtos.StatusChangeResult;
import com.lovetee.product.service.AdminProductService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

/**
 * Admin product management (admin only; store staff read products through the POS and stock screens).
 * There is no DELETE endpoint: "Xoá" is the discontinuation (PUT .../status false), images are hidden through their
 * status, and the stock is never edited here (stock documents in /api/v1/staff/inventory).
 */
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminProductController {

    private final AdminProductService adminProductService;

    /**
     * Filters: keyword (name, code, slug, SKU, barcode), categoryId (with its sub-categories), status (active |
     * inactive), stock (in | low | out), allowCustomization. sort: createdAt | price | stock | name | code with ,asc /
     * ,desc. Paging: page (zero-based), size (pageSize is still accepted).
     */
    @GetMapping("/products")
    public ApiResponse<PageResponse<ProductSummaryResponse>> getProducts(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String stock,
            @RequestParam(required = false) Boolean allowCustomization,
            @RequestParam(required = false) String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) Integer pageSize) {
        int rows = size != null ? size : pageSize != null ? pageSize : 10;
        return ApiResponse.success(adminProductService.searchProducts(keyword, categoryId, status, stock,
                allowCustomization, sort, page, rows));
    }

    @GetMapping("/products/statistics")
    public ApiResponse<ProductStatisticsResponse> getStatistics() {
        return ApiResponse.success(adminProductService.getStatistics());
    }

    @GetMapping("/products/{productId}")
    public ApiResponse<ProductDetailResponse> getProduct(@PathVariable Long productId) {
        return ApiResponse.success(adminProductService.getProduct(productId));
    }

    /** Recent sales of the product (invoice lines, newest first). */
    @GetMapping("/products/{productId}/sales")
    public ApiResponse<PageResponse<ProductSaleRow>> getSales(@PathVariable Long productId,
                                                             @RequestParam(defaultValue = "0") int page,
                                                             @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminProductService.sales(productId, page, size));
    }

    @PostMapping("/products")
    public ApiResponse<ProductDetailResponse> createProduct(@Valid @RequestBody ProductUpsertRequest request) {
        ProductDetailResponse product = adminProductService.createProduct(request);
        return new ApiResponse<>(true, "Đã thêm sản phẩm " + product.getProductCode(), product);
    }

    @PutMapping("/products/{productId}")
    public ApiResponse<ProductDetailResponse> updateProduct(
            @PathVariable Long productId,
            @Valid @RequestBody ProductUpsertRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật sản phẩm", adminProductService.updateProduct(productId, request));
    }

    /** What "Ngừng kinh doanh" would do: SKUs and units going to 0, pending orders that block it. */
    @GetMapping("/products/{productId}/discontinue-check")
    public ApiResponse<DiscontinueCheck> checkDiscontinue(@PathVariable Long productId) {
        return ApiResponse.success(adminProductService.checkProductDiscontinue(productId));
    }

    /** isActive false = "Ngừng kinh doanh" (stock of every SKU to 0), true = "Kinh doanh lại" (stock stays 0). */
    @PutMapping("/products/{productId}/status")
    public ApiResponse<StatusChangeResult> updateProductStatus(
            @PathVariable Long productId,
            @Valid @RequestBody StatusUpdateRequest request) {
        StatusChangeResult result = adminProductService.setProductStatus(productId, request.getIsActive());
        String message = request.getIsActive()
                ? "Đã kinh doanh lại " + result.code() + ". Tồn kho vẫn là 0, hãy lập phiếu nhập kho để bán"
                : "Đã ngừng kinh doanh " + result.code() + ". Tồn kho của " + result.skuWrittenOff() + " SKU (tổng "
                        + result.unitsWrittenOff() + " sản phẩm) đã về 0";
        return new ApiResponse<>(true, message, result);
    }

    @PostMapping("/products/{productId}/variants")
    public ApiResponse<ProductVariantResponse> addVariant(
            @PathVariable Long productId,
            @Valid @RequestBody VariantUpsertRequest request) {
        ProductVariantResponse variant = adminProductService.addVariant(productId, request);
        return new ApiResponse<>(true, "Đã thêm biến thể " + variant.getSku(), variant);
    }

    @PutMapping("/product-variants/{variantId}")
    public ApiResponse<ProductVariantResponse> updateVariant(
            @PathVariable Long variantId,
            @Valid @RequestBody VariantUpsertRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật biến thể", adminProductService.updateVariant(variantId, request));
    }

    @GetMapping("/product-variants/{variantId}/discontinue-check")
    public ApiResponse<DiscontinueCheck> checkVariantDiscontinue(@PathVariable Long variantId) {
        return ApiResponse.success(adminProductService.checkVariantDiscontinue(variantId));
    }

    @PutMapping("/product-variants/{variantId}/status")
    public ApiResponse<StatusChangeResult> updateVariantStatus(
            @PathVariable Long variantId,
            @Valid @RequestBody StatusUpdateRequest request) {
        StatusChangeResult result = adminProductService.setVariantStatus(variantId, request.getIsActive());
        String message = request.getIsActive()
                ? "Đã mở bán lại " + result.code() + ". Tồn kho vẫn là 0"
                : "Đã ngừng kinh doanh " + result.code() + " (" + result.unitsWrittenOff() + " sản phẩm về 0)";
        return new ApiResponse<>(true, message, result);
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
}
