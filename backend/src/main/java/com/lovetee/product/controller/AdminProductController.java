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
import com.lovetee.product.dto.admin.AdminProductDtos.NameCheck;
import com.lovetee.product.dto.admin.AdminProductDtos.ProductSaleRow;
import com.lovetee.product.dto.admin.AdminProductDtos.StatusChangeResult;
import com.lovetee.product.service.AdminProductService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * Admin product management (admin only; store staff read products through the POS and stock screens).
 * There is no DELETE endpoint: "Xoá" is the discontinuation (PUT .../status false), images are hidden through their
 * status, and the stock is never edited here (stock documents in /api/v1/staff/inventory).
 */
@Tag(name = ApiDocGroups.ADMIN_PRODUCT, description = ApiDocGroups.ADMIN_PRODUCT_DESC)
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminProductController {

    private final AdminProductService adminProductService;

    /**
     * Filters: keyword (name, code, slug, SKU), categoryId (with its sub-categories), status (active |
     * inactive), stock (in | low | out), allowCustomization. sort: createdAt | price | stock | name | code with ,asc /
     * ,desc. Paging: page (zero-based), size (pageSize is still accepted).
     */
    @Operation(summary = "Danh sách sản phẩm",
            description = "keyword: tên, mã, slug, SKU; categoryId (gồm danh mục con); status; stock: in | low | out; allowCustomization; sort: createdAt | price | stock | name | code.")
    @GetMapping("/products")
    public ApiResponse<PageResponse<ProductSummaryResponse>> getProducts(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String stock,
            @RequestParam(required = false) Boolean allowCustomization,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) Integer pageSize) {
        int rows = size != null ? size : pageSize != null ? pageSize : 10;
        return ApiResponse.success(adminProductService.searchProducts(keyword, categoryId, status, stock,
                allowCustomization, sort, fromDate, toDate, page, rows));
    }

    @Operation(summary = "Số liệu sản phẩm",
            description = "Tổng sản phẩm, đang bán, ngừng bán, số SKU hết hàng.")
    @GetMapping("/products/statistics")
    public ApiResponse<ProductStatisticsResponse> getStatistics() {
        return ApiResponse.success(adminProductService.getStatistics());
    }

    @Operation(summary = "Kiểm tra tên sản phẩm có trùng không",
            description = "So sánh sau khi bỏ khoảng trắng thừa, không phân biệt hoa thường, tính cả sản phẩm đã ngừng kinh doanh. excludeId: sản phẩm đang sửa.")
    @GetMapping("/products/name-check")
    public ApiResponse<NameCheck> checkName(@RequestParam String name, @RequestParam(required = false) Long excludeId) {
        return ApiResponse.success(adminProductService.checkName(name, excludeId));
    }

    @Operation(summary = "Chi tiết sản phẩm",
            description = "Biến thể kèm tồn theo từng cửa hàng / kho, ảnh, ngày tạo / cập nhật.")
    @GetMapping("/products/{productId}")
    public ApiResponse<ProductDetailResponse> getProduct(@PathVariable Long productId) {
        return ApiResponse.success(adminProductService.getProduct(productId));
    }

    /** Recent sales of the product (invoice lines, newest first). */
    @Operation(summary = "Lịch sử bán của sản phẩm",
            description = "Các dòng hoá đơn, mới nhất trước.")
    @GetMapping("/products/{productId}/sales")
    public ApiResponse<PageResponse<ProductSaleRow>> getSales(@PathVariable Long productId,
                                                             @RequestParam(required = false) String keyword,
                                                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                                                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
                                                             @RequestParam(defaultValue = "0") int page,
                                                             @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminProductService.sales(productId, keyword, fromDate, toDate, page, size));
    }

    @Operation(summary = "Thêm sản phẩm",
            description = "Tên không trùng sản phẩm khác (409, tính cả sản phẩm đã ngừng). SKU = {mã SP}-{MÀU}-{SIZE}, biến thể Nam / Nữ thêm -NAM / -NU. Gửi được kèm colorImages và initialImport (phiếu nhập đầu tiên): tất cả trong một transaction, lỗi bất kỳ không lưu gì; không có initialImport thì số lượng 0.")
    @PostMapping("/products")
    public ApiResponse<ProductDetailResponse> createProduct(@Valid @RequestBody ProductUpsertRequest request) {
        ProductDetailResponse product = adminProductService.createProduct(request);
        return new ApiResponse<>(true, "Đã thêm sản phẩm " + product.getProductCode(), product);
    }

    @Operation(summary = "Sửa sản phẩm",
            description = "Tên không trùng sản phẩm khác (409). Đổi giá không ảnh hưởng hoá đơn cũ.")
    @PutMapping("/products/{productId}")
    public ApiResponse<ProductDetailResponse> updateProduct(
            @PathVariable Long productId,
            @Valid @RequestBody ProductUpsertRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật sản phẩm", adminProductService.updateProduct(productId, request));
    }

    /** What "Ngừng kinh doanh" would do: SKUs and units going to 0, pending orders that block it. */
    @Operation(summary = "Kiểm tra trước khi ngừng kinh doanh",
            description = "Số SKU và số sản phẩm sẽ về 0, và các đơn online đang pending chặn thao tác này.")
    @GetMapping("/products/{productId}/discontinue-check")
    public ApiResponse<DiscontinueCheck> checkDiscontinue(@PathVariable Long productId) {
        return ApiResponse.success(adminProductService.checkProductDiscontinue(productId));
    }

    /** isActive false = "Ngừng kinh doanh" (stock of every SKU to 0), true = "Kinh doanh lại" (stock stays 0). */
    @Operation(summary = "Ngừng / kinh doanh lại sản phẩm",
            description = "isActive = false: ngừng kinh doanh, tồn của mọi SKU về 0 với biến động discontinue (cùng một transaction). isActive = true: kinh doanh lại, tồn vẫn 0.")
    @PutMapping("/products/{productId}/status")
    public ApiResponse<StatusChangeResult> updateProductStatus(
            @PathVariable Long productId,
            @Valid @RequestBody StatusUpdateRequest request) {
        StatusChangeResult result = adminProductService.setProductStatus(productId, request.getIsActive());
        String message = request.getIsActive()
                ? "Đã kinh doanh lại " + result.code() + ". Số tồn vẫn là 0, hãy lập phiếu nhập hàng để bán"
                : "Đã ngừng kinh doanh " + result.code() + ". Số tồn của " + result.skuWrittenOff() + " SKU (tổng "
                        + result.unitsWrittenOff() + " sản phẩm) đã về 0";
        return new ApiResponse<>(true, message, result);
    }

    @Operation(summary = "Thêm biến thể",
            description = "Không trùng tổ hợp màu + size (409), kể cả biến thể đã ngừng.")
    @PostMapping("/products/{productId}/variants")
    public ApiResponse<ProductVariantResponse> addVariant(
            @PathVariable Long productId,
            @Valid @RequestBody VariantUpsertRequest request) {
        ProductVariantResponse variant = adminProductService.addVariant(productId, request);
        return new ApiResponse<>(true, "Đã thêm biến thể " + variant.getSku(), variant);
    }

    @Operation(summary = "Thêm nhiều biến thể cùng màu",
            description = "Một màu, nhiều size, tạo tất cả hoặc không tạo gì: có size đã tồn tại thì 409. Biến thể mới có số lượng 0, nặng 300 g.")
    @PostMapping("/products/{productId}/variants/batch")
    public ApiResponse<List<ProductVariantResponse>> addVariants(
            @PathVariable Long productId,
            @Valid @RequestBody VariantBatchRequest request) {
        List<ProductVariantResponse> variants = adminProductService.addVariants(productId, request);
        return new ApiResponse<>(true, "Đã thêm " + variants.size() + " biến thể", variants);
    }

    @Operation(summary = "Sửa biến thể",
            description = "Size, màu, giới tính khoá sau khi tạo; sửa được giá riêng, cân nặng.")
    @PutMapping("/product-variants/{variantId}")
    public ApiResponse<ProductVariantResponse> updateVariant(
            @PathVariable Long variantId,
            @Valid @RequestBody VariantUpsertRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật biến thể", adminProductService.updateVariant(variantId, request));
    }

    @Operation(summary = "Kiểm tra trước khi ngừng một biến thể")
    @GetMapping("/product-variants/{variantId}/discontinue-check")
    public ApiResponse<DiscontinueCheck> checkVariantDiscontinue(@PathVariable Long variantId) {
        return ApiResponse.success(adminProductService.checkVariantDiscontinue(variantId));
    }

    @Operation(summary = "Ngừng / bán lại một biến thể",
            description = "Như sản phẩm nhưng chỉ cho SKU đó.")
    @PutMapping("/product-variants/{variantId}/status")
    public ApiResponse<StatusChangeResult> updateVariantStatus(
            @PathVariable Long variantId,
            @Valid @RequestBody StatusUpdateRequest request) {
        StatusChangeResult result = adminProductService.setVariantStatus(variantId, request.getIsActive());
        String message = request.getIsActive()
                ? "Đã mở bán lại " + result.code() + ". Số tồn vẫn là 0"
                : "Đã ngừng kinh doanh " + result.code() + " (" + result.unitsWrittenOff() + " sản phẩm về 0)";
        return new ApiResponse<>(true, message, result);
    }

    @Operation(summary = "Thêm ảnh sản phẩm",
            description = "colorId trống = ảnh chính; có colorId = ảnh theo màu, dùng chung mọi size của màu đó (sản phẩm phải có biến thể màu này; không làm ảnh đại diện được).")
    @PostMapping("/products/{productId}/images")
    public ApiResponse<ProductImageResponse> addImage(
            @PathVariable Long productId,
            @Valid @RequestBody ProductImageRequest request) {
        return new ApiResponse<>(true, "Đã thêm ảnh", adminProductService.addImage(productId, request));
    }

    @Operation(summary = "Sửa ảnh sản phẩm",
            description = "Ảnh đại diện (chỉ ảnh chính), thứ tự, ẩn / hiện (không xoá cứng).")
    @PutMapping("/product-images/{imageId}")
    public ApiResponse<ProductImageResponse> updateImage(
            @PathVariable Long imageId,
            @Valid @RequestBody ProductImageUpdateRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật ảnh", adminProductService.updateImage(imageId, request));
    }
}
