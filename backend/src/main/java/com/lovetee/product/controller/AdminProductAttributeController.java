package com.lovetee.product.controller;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.dto.StatusUpdateRequest;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.product.dto.admin.ProductAttributeDtos.ColorCreateRequest;
import com.lovetee.product.dto.admin.ProductAttributeDtos.ColorResponse;
import com.lovetee.product.dto.admin.ProductAttributeDtos.ColorUpdateRequest;
import com.lovetee.product.dto.admin.ProductAttributeDtos.SizeCreateRequest;
import com.lovetee.product.dto.admin.ProductAttributeDtos.SizeResponse;
import com.lovetee.product.dto.admin.ProductAttributeDtos.SizeUpdateRequest;
import com.lovetee.product.service.ProductAttributeService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** "Size & màu sắc" of Quản lý sản phẩm: the lists the product form chooses from. Admin only. */
@Tag(name = ApiDocGroups.ADMIN_PRODUCT, description = ApiDocGroups.ADMIN_PRODUCT_DESC)
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminProductAttributeController {

    private final ProductAttributeService attributeService;

    @Operation(summary = "Danh sách size",
            description = "Mọi size (cả size đã ẩn), theo thứ tự hiển thị, kèm số biến thể đang bán dùng size đó.")
    @GetMapping("/product-sizes")
    public ApiResponse<List<SizeResponse>> getSizes() {
        return ApiResponse.success(attributeService.sizes());
    }

    @Operation(summary = "Thêm size mới",
            description = "Tên tối đa 10 ký tự, không trùng (không phân biệt hoa thường). Thứ tự bỏ trống = cuối danh sách.")
    @PostMapping("/product-sizes")
    public ApiResponse<SizeResponse> createSize(@Valid @RequestBody SizeCreateRequest request) {
        SizeResponse size = attributeService.createSize(request);
        return new ApiResponse<>(true, "Đã thêm size " + size.name(), size);
    }

    @Operation(summary = "Sửa thứ tự hiển thị của size",
            description = "Tên size không đổi được vì đã nằm trong SKU của các biến thể.")
    @PutMapping("/product-sizes/{sizeId}")
    public ApiResponse<SizeResponse> updateSize(@PathVariable Integer sizeId, @Valid @RequestBody SizeUpdateRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật size", attributeService.updateSize(sizeId, request));
    }

    @Operation(summary = "Bật / tắt size",
            description = "Tắt = ẩn khỏi form sản phẩm; các biến thể đang dùng size này không bị ảnh hưởng.")
    @PutMapping("/product-sizes/{sizeId}/status")
    public ApiResponse<SizeResponse> updateSizeStatus(@PathVariable Integer sizeId, @Valid @RequestBody StatusUpdateRequest request) {
        SizeResponse size = attributeService.updateSizeStatus(sizeId, request.getIsActive());
        return new ApiResponse<>(true, request.getIsActive() ? "Đã bật size" : "Đã tắt size", size);
    }

    @Operation(summary = "Danh sách màu sắc",
            description = "Mọi màu (cả màu đã ẩn) kèm mã màu và số biến thể đang bán dùng màu đó.")
    @GetMapping("/product-colors")
    public ApiResponse<List<ColorResponse>> getColors() {
        return ApiResponse.success(attributeService.colors());
    }

    @Operation(summary = "Thêm màu mới",
            description = "Tên tối đa 50 ký tự, không trùng (không phân biệt hoa thường); hexCode dạng #RRGGBB là màu khách thấy.")
    @PostMapping("/product-colors")
    public ApiResponse<ColorResponse> createColor(@Valid @RequestBody ColorCreateRequest request) {
        ColorResponse color = attributeService.createColor(request);
        return new ApiResponse<>(true, "Đã thêm màu " + color.name(), color);
    }

    @Operation(summary = "Sửa tên, mã màu và thứ tự hiển thị của màu",
            description = "name bỏ trống = giữ tên cũ; trùng màu khác (không phân biệt hoa thường) → 409. Đổi tên chỉ đổi chữ hiển thị: SKU của biến thể đã có giữ nguyên, hoá đơn cũ giữ tên cũ, biến thể tạo sau dùng tên mới.")
    @PutMapping("/product-colors/{colorId}")
    public ApiResponse<ColorResponse> updateColor(@PathVariable Integer colorId, @Valid @RequestBody ColorUpdateRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật màu", attributeService.updateColor(colorId, request));
    }

    @Operation(summary = "Bật / tắt màu",
            description = "Tắt = ẩn khỏi form sản phẩm; các biến thể đang dùng màu này không bị ảnh hưởng.")
    @PutMapping("/product-colors/{colorId}/status")
    public ApiResponse<ColorResponse> updateColorStatus(@PathVariable Integer colorId, @Valid @RequestBody StatusUpdateRequest request) {
        ColorResponse color = attributeService.updateColorStatus(colorId, request.getIsActive());
        return new ApiResponse<>(true, request.getIsActive() ? "Đã bật màu" : "Đã tắt màu", color);
    }
}
