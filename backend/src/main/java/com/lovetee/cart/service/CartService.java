package com.lovetee.cart.service;

import com.lovetee.cart.dto.AddToCartRequest;
import com.lovetee.cart.dto.CartItemResponse;
import com.lovetee.cart.dto.CartResponse;
import com.lovetee.cart.dto.UpdateCartItemRequest;
import com.lovetee.cart.entity.CartItem;
import com.lovetee.cart.repository.CartItemRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.product.entity.ProductBundle;
import com.lovetee.product.entity.ProductImage;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductBundleRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class CartService {

    private final CartItemRepository cartItemRepository;
    private final ProductVariantRepository variantRepository;
    private final ProductBundleRepository bundleRepository;

    @Transactional(readOnly = true)
    public CartResponse getCart(Long customerId) {
        List<CartItem> cartItems = cartItemRepository.findByCustomerIdOrderByUpdatedAtDesc(customerId);
        List<CartItemResponse> responses = new ArrayList<>();
        BigDecimal subtotal = BigDecimal.ZERO;

        for (CartItem item : cartItems) {
            CartItemResponse response = toResponse(item);
            responses.add(response);
            if (response.getLineTotal() != null) {
                subtotal = subtotal.add(response.getLineTotal());
            }
        }

        return CartResponse.builder()
                .items(responses)
                .subtotalAmount(subtotal)
                .build();
    }

    public CartItemResponse addItem(Long customerId, AddToCartRequest request) {
        boolean hasVariant = request.getVariantId() != null;
        boolean hasBundle = request.getBundleId() != null;

        if (!hasVariant && !hasBundle) {
            throw new BadRequestException("Either variantId or bundleId must be provided");
        }
        if (hasVariant && hasBundle) {
            throw new BadRequestException("Cannot add both variantId and bundleId in one cart item");
        }

        if (hasVariant) {
            ProductVariant variant = variantRepository.findById(request.getVariantId())
                    .orElseThrow(() -> new ResourceNotFoundException("Product variant not found: " + request.getVariantId()));

            CartItem cartItem = cartItemRepository.findByCustomerIdAndVariant_VariantId(customerId, request.getVariantId())
                    .map(existing -> {
                        existing.setQuantity(existing.getQuantity() + request.getQuantity());
                        return existing;
                    })
                    .orElseGet(() -> CartItem.builder()
                            .customerId(customerId)
                            .variant(variant)
                            .quantity(request.getQuantity())
                            .build());

            return toResponse(cartItemRepository.save(cartItem));
        } else {
            ProductBundle bundle = bundleRepository.findById(request.getBundleId())
                    .orElseThrow(() -> new ResourceNotFoundException("Product bundle not found: " + request.getBundleId()));

            CartItem cartItem = cartItemRepository.findByCustomerIdAndBundle_BundleId(customerId, request.getBundleId())
                    .map(existing -> {
                        existing.setQuantity(existing.getQuantity() + request.getQuantity());
                        return existing;
                    })
                    .orElseGet(() -> CartItem.builder()
                            .customerId(customerId)
                            .bundle(bundle)
                            .quantity(request.getQuantity())
                            .build());

            return toResponse(cartItemRepository.save(cartItem));
        }
    }

    public CartItemResponse updateItem(Long customerId, Long cartItemId, UpdateCartItemRequest request) {
        CartItem cartItem = cartItemRepository.findByCartItemIdAndCustomerId(cartItemId, customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Cart item not found: " + cartItemId));

        cartItem.setQuantity(request.getQuantity());
        return toResponse(cartItemRepository.save(cartItem));
    }

    public void deleteItem(Long customerId, Long cartItemId) {
        CartItem cartItem = cartItemRepository.findByCartItemIdAndCustomerId(cartItemId, customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Cart item not found: " + cartItemId));
        cartItemRepository.delete(cartItem);
    }

    public void clearCart(Long customerId) {
        cartItemRepository.deleteByCustomerId(customerId);
    }

    private CartItemResponse toResponse(CartItem item) {
        if (item.getVariant() != null) {
            ProductVariant variant = item.getVariant();
            BigDecimal unitPrice = variant.getEffectivePrice();
            BigDecimal lineTotal = unitPrice.multiply(BigDecimal.valueOf(item.getQuantity()));

            String imageUrl = null;
            if (variant.getProduct() != null && variant.getProduct().getImages() != null && !variant.getProduct().getImages().isEmpty()) {
                imageUrl = variant.getProduct().getImages().stream()
                        .filter(img -> Boolean.TRUE.equals(img.getIsThumbnail()))
                        .findFirst()
                        .map(ProductImage::getImageUrl)
                        .orElse(variant.getProduct().getImages().get(0).getImageUrl());
            }

            return CartItemResponse.builder()
                    .cartItemId(item.getCartItemId())
                    .variantId(variant.getVariantId())
                    .bundleId(null)
                    .productName(variant.getProduct() != null ? variant.getProduct().getProductName() : "")
                    .size(variant.getSize())
                    .color(variant.getColor())
                    .quantity(item.getQuantity())
                    .unitPrice(unitPrice)
                    .lineTotal(lineTotal)
                    .imageUrl(imageUrl)
                    .build();
        } else if (item.getBundle() != null) {
            ProductBundle bundle = item.getBundle();
            BigDecimal unitPrice = bundle.getBundlePrice();
            BigDecimal lineTotal = unitPrice.multiply(BigDecimal.valueOf(item.getQuantity()));

            return CartItemResponse.builder()
                    .cartItemId(item.getCartItemId())
                    .variantId(null)
                    .bundleId(bundle.getBundleId())
                    .productName(bundle.getBundleName())
                    .size("Combo")
                    .color("Set cặp đôi")
                    .quantity(item.getQuantity())
                    .unitPrice(unitPrice)
                    .lineTotal(lineTotal)
                    .imageUrl(null)
                    .build();
        }

        return CartItemResponse.builder()
                .cartItemId(item.getCartItemId())
                .quantity(item.getQuantity())
                .build();
    }
}
