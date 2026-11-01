package com.lovetee.v2.admin;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.product.dto.ProductDetailResponse;
import com.lovetee.product.dto.ProductImageResponse;
import com.lovetee.product.dto.ProductVariantResponse;
import com.lovetee.product.dto.admin.AdminProductDtos.NameCheck;
import com.lovetee.product.dto.admin.ProductAttributeDtos.ColorResponse;
import com.lovetee.product.dto.admin.ProductAttributeDtos.ColorUpdateRequest;
import com.lovetee.product.dto.admin.ProductImageRequest;
import com.lovetee.product.dto.admin.ProductUpsertRequest;
import com.lovetee.product.dto.admin.VariantBatchRequest;
import com.lovetee.product.service.AdminProductService;
import com.lovetee.product.service.ProductAttributeService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * API v2 of the admin product rules that changed; the rest of the admin area moves to v2 in its stage 3. Same services
 * and same rights as /api/v1/admin (ApiAccessRules).
 */
@Tag(name = ApiDocGroups.ADMIN_PRODUCT, description = ApiDocGroups.ADMIN_PRODUCT_DESC)
@RestController
@RequestMapping(ApiVersion.V2 + "/admin")
@RequiredArgsConstructor
public class AdminProductV2Controller {

    private final AdminProductService adminProductService;
    private final ProductAttributeService attributeService;

    @Operation(summary = "Kiểm tra tên sản phẩm có trùng không",
            description = "Như v1: GET /admin/products/name-check")
    @GetMapping("/products/name-check")
    public NameCheck checkName(@RequestParam String name, @RequestParam(required = false) Long excludeId) {
        return adminProductService.checkName(name, excludeId);
    }

    @Operation(summary = "Thêm sản phẩm",
            description = "201. Kèm biến thể, ảnh, ảnh theo màu, allowPair + pairPrice và phiếu nhập đầu tiên (initialImport) trong một transaction. v1: POST /admin/products")
    @PostMapping("/products")
    @ResponseStatus(HttpStatus.CREATED)
    public ProductDetailResponse createProduct(@Valid @RequestBody ProductUpsertRequest request) {
        return adminProductService.createProduct(request);
    }

    @Operation(summary = "Sửa sản phẩm",
            description = "Tên không trùng (409); allowPair + pairPrice cho mua theo cặp, cần biến thể đang bán (409). v1: PUT /admin/products/{id}")
    @PutMapping("/products/{productId}")
    public ProductDetailResponse updateProduct(@PathVariable Long productId, @Valid @RequestBody ProductUpsertRequest request) {
        return adminProductService.updateProduct(productId, request);
    }

    @Operation(summary = "Thêm ảnh sản phẩm",
            description = "201. colorId trống = ảnh chính, có colorId = ảnh theo màu. v1: POST /admin/products/{id}/images")
    @PostMapping("/products/{productId}/images")
    @ResponseStatus(HttpStatus.CREATED)
    public ProductImageResponse addImage(@PathVariable Long productId, @Valid @RequestBody ProductImageRequest request) {
        return adminProductService.addImage(productId, request);
    }

    @Operation(summary = "Thêm nhiều biến thể cùng màu",
            description = "201 và mảng biến thể; có size đã tồn tại → 409, không tạo gì. v1: POST /admin/products/{id}/variants/batch")
    @PostMapping("/products/{productId}/variants/batch")
    @ResponseStatus(HttpStatus.CREATED)
    public List<ProductVariantResponse> addVariants(@PathVariable Long productId, @Valid @RequestBody VariantBatchRequest request) {
        return adminProductService.addVariants(productId, request);
    }

    @Operation(summary = "Sửa tên, mã màu và thứ tự hiển thị của màu",
            description = "Trùng màu khác → 409. SKU của biến thể đã có giữ nguyên. v1: PUT /admin/product-colors/{id}")
    @PutMapping("/product-colors/{colorId}")
    public ColorResponse updateColor(@PathVariable Integer colorId, @Valid @RequestBody ColorUpdateRequest request) {
        return attributeService.updateColor(colorId, request);
    }
}
