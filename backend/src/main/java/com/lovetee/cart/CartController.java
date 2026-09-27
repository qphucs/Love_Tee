package com.lovetee.cart;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;
@RestController @RequestMapping("/api/v1/cart")
public class CartController {
    @GetMapping public ApiResponse<Object> getCart() { return ApiResponse.success(null); }
    @PostMapping("/items") public ApiResponse<Object> addItem() { return ApiResponse.success(null); }
    @PutMapping("/items/{cartItemId}") public ApiResponse<Object> updateItem(@PathVariable String cartItemId) { return ApiResponse.success(null); }
    @DeleteMapping("/items/{cartItemId}") public ApiResponse<Object> deleteItem(@PathVariable String cartItemId) { return ApiResponse.success(null); }
    @DeleteMapping public ApiResponse<Object> clearCart() { return ApiResponse.success(null); }
}
