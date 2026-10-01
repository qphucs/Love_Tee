package com.lovetee.product;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;

@RestController
@RequestMapping("/api/v1")
public class ProductController {
    @Autowired
    private ProductService productService;

    @GetMapping("/categories")
    public ApiResponse<Object> getCategories() {
        return ApiResponse.success(productService.getAllCategories());
    }

    @GetMapping("/products")
    public ApiResponse<Object> getProducts() {
        return ApiResponse.success(productService.getAllProducts());
    }

    @GetMapping("/products/{productId}")
    public ApiResponse<Object> getProduct(@PathVariable String productId) {
        return ApiResponse.success(productService.getProductById(productId));
    }

    @GetMapping("/product-bundles")
    public ApiResponse<Object> getBundles() {
        return ApiResponse.success(productService.getAllBundles());
    }

    @GetMapping("/product-bundles/{bundleId}")
    public ApiResponse<Object> getBundle(@PathVariable String bundleId) {
        return ApiResponse.success(null);
    }
}

