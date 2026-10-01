package com.lovetee.product;

import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;

@RestController
@RequestMapping("/api/v1")
public class ProductController {
    @GetMapping("/categories")
    public ApiResponse<Object> getCategories() {
        return ApiResponse.success(null);
    }

    @GetMapping("/products")
    public ApiResponse<Object> getProducts() {
        return ApiResponse.success(null);
    }

    @GetMapping("/products/{productId}")
    public ApiResponse<Object> getProduct(@PathVariable String productId) {
        return ApiResponse.success(null);
    }

    @GetMapping("/product-bundles")
    public ApiResponse<Object> getBundles() {
        return ApiResponse.success(null);
    }

    @GetMapping("/product-bundles/{bundleId}")
    public ApiResponse<Object> getBundle(@PathVariable String bundleId) {
        return ApiResponse.success(null);
    }

}
