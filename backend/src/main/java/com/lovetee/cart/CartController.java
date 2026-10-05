package com.lovetee.cart;

import com.lovetee.cart.dto.AddToCartRequest;
import com.lovetee.cart.dto.CartItemResponse;
import com.lovetee.cart.dto.CartResponse;
import com.lovetee.cart.dto.UpdateCartItemRequest;
import com.lovetee.cart.service.CartService;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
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
    public ApiResponse<CartResponse> getCart() {
        CartResponse cart = cartService.getCart(securityUtils.getCurrentCustomerId());
        return ApiResponse.success(cart);
    }

    @PostMapping("/items")
    public ApiResponse<CartItemResponse> addItem(@Valid @RequestBody AddToCartRequest body) {
        CartItemResponse response = cartService.addItem(securityUtils.getCurrentCustomerId(), body);
        return ApiResponse.success(response);
    }

    @PutMapping("/items/{cartItemId}")
    public ApiResponse<CartItemResponse> updateItem(
            @PathVariable Long cartItemId,
            @Valid @RequestBody UpdateCartItemRequest body) {
        CartItemResponse response = cartService.updateItem(securityUtils.getCurrentCustomerId(), cartItemId, body);
        return ApiResponse.success(response);
    }

    /** Removes a line from the customer's own cart (cart lines are temporary, not business records). */
    @DeleteMapping("/items/{cartItemId}")
    public ApiResponse<String> deleteItem(@PathVariable Long cartItemId) {
        cartService.deleteItem(securityUtils.getCurrentCustomerId(), cartItemId);
        return ApiResponse.success("Item removed from cart");
    }

    @DeleteMapping
    public ApiResponse<String> clearCart() {
        cartService.clearCart(securityUtils.getCurrentCustomerId());
        return ApiResponse.success("Cart cleared successfully");
    }
}
