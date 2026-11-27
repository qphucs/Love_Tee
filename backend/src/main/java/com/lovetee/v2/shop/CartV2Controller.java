package com.lovetee.v2.shop;

import com.lovetee.cart.dto.AddPairToCartRequest;
import com.lovetee.cart.dto.AddToCartRequest;
import com.lovetee.cart.dto.CartItemResponse;
import com.lovetee.cart.dto.CartResponse;
import com.lovetee.cart.dto.UpdateCartItemRequest;
import com.lovetee.cart.service.CartService;
import com.lovetee.checkout.dto.CheckoutPreviewRequest;
import com.lovetee.checkout.dto.CheckoutPreviewResponse;
import com.lovetee.checkout.service.CheckoutService;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.voucher.dto.response.AvailableVoucherResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;
import java.util.List;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.annotations.responses.ApiResponse;

/** API v2: the customer's cart and the checkout preview. Cart lines are temporary data, so they can be deleted. */
@Tag(name = ApiDocGroups.CART, description = ApiDocGroups.CART_DESC)
@RestController
@RequestMapping(ApiVersion.V2)
@RequiredArgsConstructor
public class CartV2Controller {

    private final CartService cartService;
    private final CheckoutService checkoutService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Xem giỏ hàng",
            description = "v1: GET /cart")
    @GetMapping("/cart")
    public CartResponse cart() {
        return cartService.getCart(securityUtils.getCurrentCustomerId());
    }

    /** 201 with the line (adding a variant already in the cart raises its quantity). */
    @Operation(summary = "Thêm sản phẩm vào giỏ",
            description = "201 + Location /api/v2/cart/items/{id}. v1: POST /cart/items",
            responses = {@ApiResponse(responseCode = "201", description = "Đã tạo (header Location trỏ tới tài nguyên mới)")})
    @PostMapping("/cart/items")
    public ResponseEntity<CartItemResponse> addItem(@Valid @RequestBody AddToCartRequest request) {
        CartItemResponse item = cartService.addItem(securityUtils.getCurrentCustomerId(), request);
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/cart/items/" + item.getCartItemId())).body(item);
    }

    /** 201 with the two lines of the pair (the same two variants already in the cart as a pair get more pairs). */
    @Operation(summary = "Thêm một cặp áo vào giỏ",
            description = "201 với hai dòng giỏ chung pairGroupId; quantity = số cặp. Sản phẩm phải mở bán áo cặp. v1: POST /cart/pairs",
            responses = {@ApiResponse(responseCode = "201", description = "Đã thêm cặp")})
    @PostMapping("/cart/pairs")
    public ResponseEntity<List<CartItemResponse>> addPair(@Valid @RequestBody AddPairToCartRequest request) {
        List<CartItemResponse> lines = cartService.addPair(securityUtils.getCurrentCustomerId(), request);
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/cart/items/" + lines.get(0).getCartItemId())).body(lines);
    }

    @Operation(summary = "Đổi số lượng một dòng giỏ hàng",
            description = "PATCH { quantity, variantId? }: variantId = màu / size khác của cùng sản phẩm (trùng một dòng đã có thì gộp). PUT → 405. v1: PUT /cart/items/{id}")
    @PatchMapping("/cart/items/{cartItemId}")
    public CartItemResponse updateItem(@PathVariable Long cartItemId, @Valid @RequestBody UpdateCartItemRequest request) {
        return cartService.updateItem(securityUtils.getCurrentCustomerId(), cartItemId, request);
    }

    @Operation(summary = "Bỏ một dòng khỏi giỏ",
            description = "204. v1: DELETE /cart/items/{id}")
    @DeleteMapping("/cart/items/{cartItemId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteItem(@PathVariable Long cartItemId) {
        cartService.deleteItem(securityUtils.getCurrentCustomerId(), cartItemId);
    }

    /** Empties the cart. */
    @Operation(summary = "Xoá toàn bộ giỏ hàng",
            description = "204. v1: DELETE /cart")
    @DeleteMapping("/cart/items")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void clear() {
        cartService.clearCart(securityUtils.getCurrentCustomerId());
    }

    /** Totals of the cart with the chosen vouchers (nothing is saved). */
    @Operation(summary = "Xem trước đơn hàng",
            description = "v1: POST /checkout/preview")
    @PostMapping("/checkout/preview")
    public CheckoutPreviewResponse preview(@RequestBody(required = false) CheckoutPreviewRequest request) {
        return checkoutService.previewCheckout(securityUtils.getCurrentCustomerId(), request);
    }

    /** Voucher picker: the discount each voucher gives this cart, or why it cannot be used. */
    @Operation(summary = "Voucher dùng được cho giỏ hiện tại",
            description = "Mảng. v1: GET /checkout/vouchers")
    @GetMapping("/checkout/vouchers")
    public List<AvailableVoucherResponse> checkoutVouchers(@RequestParam(required = false) List<Long> cartItemIds) {
        return checkoutService.voucherOptions(securityUtils.getCurrentCustomerId(), cartItemIds);
    }
}
