package com.lovetee.cart;

import com.lovetee.cart.dto.AddToCartRequest;
import com.lovetee.cart.dto.CartItemResponse;
import com.lovetee.cart.dto.CartResponse;
import com.lovetee.cart.dto.UpdateCartItemRequest;
import com.lovetee.cart.service.CartService;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/cart")
@RequiredArgsConstructor
public class CartController {

    private final CartService cartService;
    private final SecurityUtils securityUtils;

    @GetMapping
    public ApiResponse<CartResponse> getCart(HttpServletRequest request) {
        Long customerId = securityUtils.getCurrentCustomerId(request);
        CartResponse cart = cartService.getCart(customerId);
        return ApiResponse.success(cart);
    }

    @PostMapping("/items")
    public ApiResponse<CartItemResponse> addItem(
            HttpServletRequest request,
            @Valid @RequestBody AddToCartRequest body) {
        Long customerId = securityUtils.getCurrentCustomerId(request);
        CartItemResponse response = cartService.addItem(customerId, body);
        return ApiResponse.success(response);
    }

    @PutMapping("/items/{cartItemId}")
    public ApiResponse<CartItemResponse> updateItem(
            HttpServletRequest request,
            @PathVariable Long cartItemId,
            @Valid @RequestBody UpdateCartItemRequest body) {
        Long customerId = securityUtils.getCurrentCustomerId(request);
        CartItemResponse response = cartService.updateItem(customerId, cartItemId, body);
        return ApiResponse.success(response);
    }

    @DeleteMapping("/items/{cartItemId}")
    public ApiResponse<String> deleteItem(
            HttpServletRequest request,
            @PathVariable Long cartItemId) {
        Long customerId = securityUtils.getCurrentCustomerId(request);
        cartService.deleteItem(customerId, cartItemId);
        return ApiResponse.success("Item removed from cart");
    }

    @DeleteMapping
    public ApiResponse<String> clearCart(HttpServletRequest request) {
        Long customerId = securityUtils.getCurrentCustomerId(request);
        cartService.clearCart(customerId);
        return ApiResponse.success("Cart cleared successfully");
    }
}
