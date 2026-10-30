package com.lovetee.cart.service;

import com.lovetee.cart.dto.AddToCartRequest;
import com.lovetee.cart.dto.CartItemResponse;
import com.lovetee.cart.dto.CartResponse;
import com.lovetee.cart.dto.UpdateCartItemRequest;
import com.lovetee.cart.entity.CartItem;
import com.lovetee.cart.repository.CartItemRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.product.entity.ProductBundle;
import com.lovetee.product.entity.ProductImage;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductBundleRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.product.service.ProductMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Transactional
public class CartService {

    private final CartItemRepository cartItemRepository;
    private final ProductVariantRepository variantRepository;
    private final ProductBundleRepository bundleRepository;
    private final ProductMapper productMapper;

    @Transactional(readOnly = true)
    public CartResponse getCart(Long customerId) {
        return getCart(customerId, null);
    }

    /**
     * The cart of the checkout: only the ticked lines (see {@link #selectItems}); totals and the unavailable flag
     * cover those lines only, so an unavailable line left unticked does not block the checkout.
     */
    @Transactional(readOnly = true)
    public CartResponse getCart(Long customerId, Collection<Long> cartItemIds) {
        List<CartItem> cartItems = selectItems(customerId, cartItemIds);
        Map<Long, Integer> available = productMapper.availableByVariantId(
                cartItems.stream().map(CartItem::getVariant).filter(Objects::nonNull).toList());
        List<CartItemResponse> responses = new ArrayList<>();
        BigDecimal subtotal = BigDecimal.ZERO;

        boolean unavailable = false;
        for (CartItem item : cartItems) {
            CartItemResponse response = toResponse(item, available);
            responses.add(response);
            if (!Boolean.TRUE.equals(response.getAvailable())) {
                unavailable = true;
            } else if (response.getLineTotal() != null) {
                subtotal = subtotal.add(response.getLineTotal());
            }
        }

        return CartResponse.builder()
                .items(responses)
                .subtotalAmount(subtotal)
                .hasUnavailableItems(unavailable)
                .build();
    }

    /**
     * Lines of the customer's cart picked for a checkout, newest first. null ids = every line; an empty list is
     * refused (nothing ticked); an id that is not (or no longer) a line of this cart is refused too, so the customer
     * reloads instead of ordering something else than what is on screen.
     */
    @Transactional(readOnly = true)
    public List<CartItem> selectItems(Long customerId, Collection<Long> cartItemIds) {
        List<CartItem> all = cartItemRepository.findByCustomerIdOrderByUpdatedAtDesc(customerId);
        if (cartItemIds == null) {
            return all;
        }
        LinkedHashSet<Long> wanted = new LinkedHashSet<>(cartItemIds);
        if (wanted.isEmpty()) {
            throw new BadRequestException("Vui lòng chọn ít nhất một sản phẩm để thanh toán");
        }
        List<CartItem> selected = all.stream().filter(item -> wanted.contains(item.getCartItemId())).toList();
        if (selected.size() != wanted.size()) {
            throw new ConflictException("Giỏ hàng đã thay đổi, có sản phẩm đã chọn không còn trong giỏ. Vui lòng tải lại giỏ hàng");
        }
        return selected;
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
            ensureVariantIsSellable(variant);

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
            ensureEnoughStock(variant, cartItem.getQuantity());

            return toResponse(cartItemRepository.save(cartItem));
        } else {
            ProductBundle bundle = bundleRepository.findById(request.getBundleId())
                    .orElseThrow(() -> new ResourceNotFoundException("Product bundle not found: " + request.getBundleId()));
            if (!Boolean.TRUE.equals(bundle.getIsActive())) {
                throw new BadRequestException("Set sản phẩm này hiện không còn bán");
            }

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

        Long newVariantId = request.getVariantId();
        if (newVariantId != null) {
            if (cartItem.getVariant() == null) {
                throw new BadRequestException("Set sản phẩm không có màu / size để đổi");
            }
            if (!newVariantId.equals(cartItem.getVariant().getVariantId())) {
                return changeVariant(customerId, cartItem, newVariantId, request.getQuantity());
            }
        }

        if (cartItem.getVariant() != null) {
            ensureVariantIsSellable(cartItem.getVariant());
            ensureEnoughStock(cartItem.getVariant(), request.getQuantity());
        }
        cartItem.setQuantity(request.getQuantity());
        return toResponse(cartItemRepository.save(cartItem));
    }

    /**
     * Another colour / size of the same product for a cart line. When that variant is already a line of the cart the
     * two become one (quantities added), otherwise the line keeps its place and moves to the new variant.
     */
    private CartItemResponse changeVariant(Long customerId, CartItem cartItem, Long variantId, int quantity) {
        ProductVariant variant = variantRepository.findById(variantId)
                .orElseThrow(() -> new ResourceNotFoundException("Product variant not found: " + variantId));
        ensureVariantIsSellable(variant);
        Long currentProductId = cartItem.getVariant().getProduct() != null ? cartItem.getVariant().getProduct().getProductId() : null;
        if (currentProductId == null || !currentProductId.equals(variant.getProduct().getProductId())) {
            throw new BadRequestException("Chỉ đổi được màu / size của cùng một sản phẩm");
        }

        Optional<CartItem> sameVariant = cartItemRepository.findByCustomerIdAndVariant_VariantId(customerId, variantId);
        if (sameVariant.isPresent()) {
            CartItem target = sameVariant.get();
            int total = target.getQuantity() + quantity;
            ensureEnoughStock(variant, total);
            target.setQuantity(total);
            cartItemRepository.delete(cartItem);
            return toResponse(cartItemRepository.save(target));
        }
        ensureEnoughStock(variant, quantity);
        cartItem.setVariant(variant);
        cartItem.setQuantity(quantity);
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

    /** Discontinued products or variants and products of a category that is off (is_active = 0, deleted_at set). */
    public static boolean isSellable(ProductVariant variant) {
        return variant != null && Boolean.TRUE.equals(variant.getIsActive())
                && variant.getProduct() != null
                && Boolean.TRUE.equals(variant.getProduct().getIsActive())
                && variant.getProduct().getDeletedAt() == null
                && variant.getProduct().getCategory() != null
                && Boolean.TRUE.equals(variant.getProduct().getCategory().getIsActive());
    }

    private void ensureVariantIsSellable(ProductVariant variant) {
        if (!isSellable(variant)) {
            throw new BadRequestException("Sản phẩm đã ngừng bán");
        }
    }

    private void ensureEnoughStock(ProductVariant variant, int requestedQuantity) {
        // what can still be ordered: stock minus the quantity held for pending online orders
        int available = productMapper.availableByVariantId(List.of(variant)).getOrDefault(variant.getVariantId(), 0);
        if (requestedQuantity > available) {
            throw new BadRequestException(available == 0
                    ? "Sản phẩm đã hết hàng"
                    : "Chỉ còn " + available + " sản phẩm có thể đặt");
        }
    }

    private CartItemResponse toResponse(CartItem item) {
        return toResponse(item, item.getVariant() == null ? Map.of()
                : productMapper.availableByVariantId(List.of(item.getVariant())));
    }

    /** available: what can still be ordered per variant id (stock minus pending online orders). */
    private CartItemResponse toResponse(CartItem item, Map<Long, Integer> available) {
        if (item.getVariant() != null) {
            ProductVariant variant = item.getVariant();
            int left = available.getOrDefault(variant.getVariantId(), 0);
            String reason = !isSellable(variant) ? "Sản phẩm đã ngừng bán"
                    : left == 0 ? "Sản phẩm đã hết hàng"
                    : item.getQuantity() > left ? "Chỉ còn " + left + " sản phẩm có thể đặt, vui lòng giảm số lượng"
                    : null;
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
                    .productId(variant.getProduct() != null ? variant.getProduct().getProductId() : null)
                    .variantId(variant.getVariantId())
                    .bundleId(null)
                    .productName(variant.getProduct() != null ? variant.getProduct().getProductName() : "")
                    .size(variant.getSize())
                    .color(variant.getColor())
                    .quantity(item.getQuantity())
                    .unitPrice(unitPrice)
                    .lineTotal(lineTotal)
                    .imageUrl(imageUrl)
                    .available(reason == null)
                    .unavailableReason(reason)
                    .availableQuantity(left)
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
