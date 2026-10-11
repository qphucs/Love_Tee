package com.lovetee.v2.shop;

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

/** API v2: the customer's cart and the checkout preview. Cart lines are temporary data, so they can be deleted. */
@RestController
@RequestMapping(ApiVersion.V2)
@RequiredArgsConstructor
public class CartV2Controller {

    private final CartService cartService;
    private final CheckoutService checkoutService;
    private final SecurityUtils securityUtils;

    @GetMapping("/cart")
    public CartResponse cart() {
        return cartService.getCart(securityUtils.getCurrentCustomerId());
    }

    /** 201 with the line (adding a variant already in the cart raises its quantity). */
    @PostMapping("/cart/items")
    public ResponseEntity<CartItemResponse> addItem(@Valid @RequestBody AddToCartRequest request) {
        CartItemResponse item = cartService.addItem(securityUtils.getCurrentCustomerId(), request);
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/cart/items/" + item.getCartItemId())).body(item);
    }

    @PatchMapping("/cart/items/{cartItemId}")
    public CartItemResponse updateItem(@PathVariable Long cartItemId, @Valid @RequestBody UpdateCartItemRequest request) {
        return cartService.updateItem(securityUtils.getCurrentCustomerId(), cartItemId, request);
    }

    @DeleteMapping("/cart/items/{cartItemId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteItem(@PathVariable Long cartItemId) {
        cartService.deleteItem(securityUtils.getCurrentCustomerId(), cartItemId);
    }

    /** Empties the cart. */
    @DeleteMapping("/cart/items")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void clear() {
        cartService.clearCart(securityUtils.getCurrentCustomerId());
    }

    /** Totals of the cart with the chosen vouchers (nothing is saved). */
    @PostMapping("/checkout/preview")
    public CheckoutPreviewResponse preview(@RequestBody(required = false) CheckoutPreviewRequest request) {
        return checkoutService.previewCheckout(securityUtils.getCurrentCustomerId(), request);
    }

    /** Voucher picker: the discount each voucher gives this cart, or why it cannot be used. */
    @GetMapping("/checkout/vouchers")
    public List<AvailableVoucherResponse> checkoutVouchers() {
        return checkoutService.voucherOptions(securityUtils.getCurrentCustomerId());
    }
}
