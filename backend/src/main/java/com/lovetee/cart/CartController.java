package com.lovetee.cart;

import com.lovetee.cart.dto.AddPairToCartRequest;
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
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

import java.util.List;

@Tag(name = ApiDocGroups.CART, description = ApiDocGroups.CART_DESC)
@RestController
@RequestMapping("/api/v1/cart")
@RequiredArgsConstructor
public class CartController {

    private final CartService cartService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Xem giỏ hàng",
            description = "Dòng có sản phẩm đã ngừng bán được đánh dấu available = false (\"Sản phẩm đã ngừng bán\").")
    @GetMapping
    public ApiResponse<CartResponse> getCart() {
        CartResponse cart = cartService.getCart(securityUtils.getCurrentCustomerId());
        return ApiResponse.success(cart);
    }

    @Operation(summary = "Thêm sản phẩm vào giỏ",
            description = "Từ chối biến thể / sản phẩm đã ngừng bán hoặc số lượng vượt số tồn.")
    @PostMapping("/items")
    public ApiResponse<CartItemResponse> addItem(@Valid @RequestBody AddToCartRequest body) {
        CartItemResponse response = cartService.addItem(securityUtils.getCurrentCustomerId(), body);
        return ApiResponse.success(response);
    }

    @Operation(summary = "Thêm một cặp áo vào giỏ",
            description = "Hai biến thể của cùng một sản phẩm cho phép mua cặp (trùng nhau cũng được); quantity = số cặp. Trả 2 dòng cùng pairGroupId, giá chia từ giá cặp. Cặp giống hệt đã có trong giỏ thì tăng số lượng.")
    @PostMapping("/pairs")
    public ApiResponse<List<CartItemResponse>> addPair(@Valid @RequestBody AddPairToCartRequest body) {
        return ApiResponse.success(cartService.addPair(securityUtils.getCurrentCustomerId(), body));
    }

    @Operation(summary = "Đổi số lượng, màu hoặc size một dòng giỏ hàng",
            description = "quantity bắt buộc; variantId (không bắt buộc) = màu / size khác của cùng sản phẩm, trùng một dòng đã có thì gộp hai dòng. Dòng của một cặp: đổi số lượng cả cặp, không đổi được màu / size.")
    @PutMapping("/items/{cartItemId}")
    public ApiResponse<CartItemResponse> updateItem(
            @PathVariable Long cartItemId,
            @Valid @RequestBody UpdateCartItemRequest body) {
        CartItemResponse response = cartService.updateItem(securityUtils.getCurrentCustomerId(), cartItemId, body);
        return ApiResponse.success(response);
    }

    /** Removes a line from the customer's own cart (cart lines are temporary, not business records). */
    @Operation(summary = "Bỏ một dòng khỏi giỏ (dòng của cặp thì bỏ cả cặp)",
            description = "DELETE duy nhất cùng với \"xoá giỏ\": dòng giỏ hàng là dữ liệu tạm, không phải dữ liệu nghiệp vụ.")
    @DeleteMapping("/items/{cartItemId}")
    public ApiResponse<String> deleteItem(@PathVariable Long cartItemId) {
        cartService.deleteItem(securityUtils.getCurrentCustomerId(), cartItemId);
        return ApiResponse.success("Item removed from cart");
    }

    @Operation(summary = "Xoá toàn bộ giỏ hàng")
    @DeleteMapping
    public ApiResponse<String> clearCart() {
        cartService.clearCart(securityUtils.getCurrentCustomerId());
        return ApiResponse.success("Cart cleared successfully");
    }
}
