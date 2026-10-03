package com.lovetee.product;

import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.category.CategoryService;

@RestController 
@RequestMapping("/api/v1")
public class ProductController {

    private final ProductService productService;
    private final CategoryService categoryService;

    public ProductController(ProductService productService, CategoryService categoryService) {
        this.productService = productService;
        this.categoryService = categoryService;
    }

    @GetMapping("/categories") 
    public ApiResponse<Object> getCategories() { 
        return ApiResponse.success(categoryService.getAll()); 
    }

    @GetMapping("/products") 
    public ApiResponse<Object> getProducts() { 
        return ApiResponse.success(productService.getProducts()); 
    }

    @GetMapping("/products/{productId}") 
    public ApiResponse<Object> getProduct(@PathVariable Integer productId) { 
        return ApiResponse.success(productService.getProduct(productId)); 
    }

    @GetMapping("/product-bundles") 
    public ApiResponse<Object> getBundles() { return ApiResponse.success(null); }

    @GetMapping("/product-bundles/{bundleId}") 
    public ApiResponse<Object> getBundle(@PathVariable String bundleId) { return ApiResponse.success(null); }
}
