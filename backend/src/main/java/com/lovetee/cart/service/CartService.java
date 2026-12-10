package com.lovetee.cart.service;

import com.lovetee.cart.dto.AddPairToCartRequest;
import com.lovetee.cart.dto.AddToCartRequest;
import com.lovetee.cart.dto.CartItemResponse;
import com.lovetee.cart.dto.CartResponse;
import com.lovetee.cart.dto.UpdateCartItemRequest;
import com.lovetee.cart.entity.CartItem;
import com.lovetee.cart.repository.CartItemRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.product.entity.ProductImage;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.product.service.ProductMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * The cart of a customer.
 * <ul>
 *   <li>A single line ("Áo đơn") is one variant bought on its own: price of one shirt (sale applied) x quantity, even
 *       for several shirts.</li>
 *   <li>A pair ("Áo cặp") is two lines sharing a pairGroupId: two shirts of the same product, each with its own size
 *       and colour (or the same variant twice), at the pair price. quantity of both lines = number of pairs. The two
 *       lines change, are ticked and are removed together.</li>
 * </ul>
 * Prices come from {@link CartLinePricing}.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class CartService {

    public static final String PAIR_NOT_SOLD = "Sản phẩm không còn bán theo cặp";

    private final CartItemRepository cartItemRepository;
    private final ProductVariantRepository variantRepository;
    private final ProductMapper productMapper;
    private final CartLinePricing linePricing;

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
        List<CartItem> cartItems = keepPairsTogether(selectItems(customerId, cartItemIds));
        Map<Long, Integer> available = productMapper.availableByVariantId(
                cartItems.stream().map(CartItem::getVariant).filter(Objects::nonNull).toList());
        Map<Long, CartLinePricing.LinePrice> prices = linePricing.pricesOf(cartItems);
        List<CartItemResponse> responses = new ArrayList<>();
        BigDecimal subtotal = BigDecimal.ZERO;

        boolean unavailable = false;
        for (CartItem item : cartItems) {
            CartItemResponse response = toResponse(item, available, prices, cartItems);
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
     * reloads instead of ordering something else than what is on screen. Half a pair cannot be picked.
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
        Set<String> pickedPairs = selected.stream().map(CartItem::getPairGroupId).filter(Objects::nonNull)
                .collect(Collectors.toSet());
        for (String pair : pickedPairs) {
            long inCart = all.stream().filter(item -> pair.equals(item.getPairGroupId())).count();
            long picked = selected.stream().filter(item -> pair.equals(item.getPairGroupId())).count();
            if (picked != inCart) {
                throw new BadRequestException("Cặp áo phải được chọn cả hai áo");
            }
        }
        return selected;
    }

    /** The two lines of a pair next to each other (the older one first), in the order of the first of them. */
    private static List<CartItem> keepPairsTogether(List<CartItem> lines) {
        List<CartItem> ordered = new ArrayList<>();
        Set<String> placed = new java.util.HashSet<>();
        for (CartItem line : lines) {
            if (line.getPairGroupId() == null) {
                ordered.add(line);
            } else if (placed.add(line.getPairGroupId())) {
                lines.stream().filter(other -> line.getPairGroupId().equals(other.getPairGroupId()))
                        .sorted(Comparator.comparing(CartItem::getCartItemId, Comparator.nullsLast(Comparator.naturalOrder())))
                        .forEach(ordered::add);
            }
        }
        return ordered;
    }

    /** Prices of these lines now (the invoice snapshots them). */
    @Transactional(readOnly = true)
    public Map<Long, CartLinePricing.LinePrice> pricesOf(Collection<CartItem> lines) {
        return linePricing.pricesOf(lines);
    }

    public CartItemResponse addItem(Long customerId, AddToCartRequest request) {
        ProductVariant variant = variantRepository.findById(request.getVariantId())
                .orElseThrow(() -> new ResourceNotFoundException("Product variant not found: " + request.getVariantId()));
        ensureVariantIsSellable(variant);

        CartItem cartItem = cartItemRepository.findByCustomerIdAndVariant_VariantIdAndPairGroupIdIsNull(customerId, request.getVariantId())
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
    }

    /**
     * A pair of two shirts of the same product (each its own size and colour, the same variant twice allowed). The same
     * two variants already in the cart as a pair get more pairs. Answers the two lines (the older one first).
     */
    public List<CartItemResponse> addPair(Long customerId, AddPairToCartRequest request) {
        ProductVariant first = findVariant(request.getFirstVariantId());
        ProductVariant second = findVariant(request.getSecondVariantId());
        ensureVariantIsSellable(first);
        ensureVariantIsSellable(second);
        if (!first.getProduct().getProductId().equals(second.getProduct().getProductId())) {
            throw new BadRequestException("Hai áo của một cặp phải cùng một sản phẩm");
        }
        if (!Boolean.TRUE.equals(first.getProduct().getAllowPair())) {
            throw new BadRequestException("Sản phẩm này chưa mở bán theo cặp");
        }
        List<CartItem> existing = findSamePair(customerId, first.getVariantId(), second.getVariantId());
        int pairs = request.getQuantity() + (existing.isEmpty() ? 0 : existing.get(0).getQuantity());
        ensureEnoughForPair(first, second, pairs);
        List<CartItem> lines;
        if (!existing.isEmpty()) {
            existing.forEach(line -> line.setQuantity(pairs));
            lines = cartItemRepository.saveAll(existing);
        } else {
            String group = UUID.randomUUID().toString();
            CartItem firstLine = cartItemRepository.save(CartItem.builder().customerId(customerId).variant(first)
                    .pairGroupId(group).quantity(pairs).build());
            CartItem secondLine = cartItemRepository.save(CartItem.builder().customerId(customerId).variant(second)
                    .pairGroupId(group).quantity(pairs).build());
            lines = List.of(firstLine, secondLine);
        }
        return toResponses(lines);
    }

    /** Pair lines of the cart made of these two variants (in any order), or empty. */
    private List<CartItem> findSamePair(Long customerId, Long firstVariantId, Long secondVariantId) {
        List<Long> wanted = sorted(firstVariantId, secondVariantId);
        return cartItemRepository.findByCustomerIdAndPairGroupIdIsNotNull(customerId).stream()
                .collect(Collectors.groupingBy(CartItem::getPairGroupId))
                .values().stream()
                .filter(group -> group.size() == 2
                        && sorted(group.get(0).getVariant().getVariantId(), group.get(1).getVariant().getVariantId()).equals(wanted))
                .findFirst().orElse(List.of());
    }

    private static List<Long> sorted(Long a, Long b) {
        return a <= b ? List.of(a, b) : List.of(b, a);
    }

    public CartItemResponse updateItem(Long customerId, Long cartItemId, UpdateCartItemRequest request) {
        CartItem cartItem = cartItemRepository.findByCartItemIdAndCustomerId(cartItemId, customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Cart item not found: " + cartItemId));

        Long newVariantId = request.getVariantId();
        if (cartItem.getPairGroupId() != null) {
            if (newVariantId != null && !newVariantId.equals(cartItem.getVariant().getVariantId())) {
                throw new BadRequestException("Không đổi màu / size trong một cặp được, hãy xoá cặp rồi thêm lại");
            }
            return updatePair(customerId, cartItem, request.getQuantity());
        }
        if (newVariantId != null && !newVariantId.equals(cartItem.getVariant().getVariantId())) {
            return changeVariant(customerId, cartItem, newVariantId, request.getQuantity());
        }

        ensureVariantIsSellable(cartItem.getVariant());
        ensureEnoughStock(cartItem.getVariant(), request.getQuantity());
        cartItem.setQuantity(request.getQuantity());
        return toResponse(cartItemRepository.save(cartItem));
    }

    /** New number of pairs for both lines of the pair; answers the line that was changed. */
    private CartItemResponse updatePair(Long customerId, CartItem line, int pairs) {
        List<CartItem> lines = cartItemRepository.findByCustomerIdAndPairGroupId(customerId, line.getPairGroupId());
        if (lines.size() != 2) {
            throw new ConflictException("Cặp áo không còn đủ hai áo, hãy xoá cặp rồi thêm lại");
        }
        lines.forEach(item -> ensureVariantIsSellable(item.getVariant()));
        ensureEnoughForPair(lines.get(0).getVariant(), lines.get(1).getVariant(), pairs);
        lines.forEach(item -> item.setQuantity(pairs));
        List<CartItemResponse> responses = toResponses(cartItemRepository.saveAll(lines));
        return responses.stream().filter(response -> response.getCartItemId().equals(line.getCartItemId()))
                .findFirst().orElse(responses.get(0));
    }

    /**
     * Another colour / size of the same product for a single line. When that variant is already a single line of the
     * cart the two become one (quantities added), otherwise the line keeps its place and moves to the new variant.
     */
    private CartItemResponse changeVariant(Long customerId, CartItem cartItem, Long variantId, int quantity) {
        ProductVariant variant = findVariant(variantId);
        ensureVariantIsSellable(variant);
        Long currentProductId = cartItem.getVariant().getProduct() != null ? cartItem.getVariant().getProduct().getProductId() : null;
        if (currentProductId == null || !currentProductId.equals(variant.getProduct().getProductId())) {
            throw new BadRequestException("Chỉ đổi được màu / size của cùng một sản phẩm");
        }

        Optional<CartItem> sameVariant = cartItemRepository.findByCustomerIdAndVariant_VariantIdAndPairGroupIdIsNull(customerId, variantId);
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

    /** Removes the line, or both lines of a pair. */
    public void deleteItem(Long customerId, Long cartItemId) {
        CartItem cartItem = cartItemRepository.findByCartItemIdAndCustomerId(cartItemId, customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Cart item not found: " + cartItemId));
        if (cartItem.getPairGroupId() != null) {
            cartItemRepository.deleteAll(cartItemRepository.findByCustomerIdAndPairGroupId(customerId, cartItem.getPairGroupId()));
            return;
        }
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
                && !Boolean.TRUE.equals(variant.getProduct().getIsGift())
                && variant.getProduct().getCategory() != null
                && Boolean.TRUE.equals(variant.getProduct().getCategory().getIsActive());
    }

    /** A line can be ordered: sellable, and a pair line needs a product still sold as a pair. */
    public static boolean isLineSellable(CartItem line) {
        return isSellable(line.getVariant())
                && (line.getPairGroupId() == null || Boolean.TRUE.equals(line.getVariant().getProduct().getAllowPair()));
    }

    private ProductVariant findVariant(Long variantId) {
        return variantRepository.findById(variantId)
                .orElseThrow(() -> new ResourceNotFoundException("Product variant not found: " + variantId));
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

    /** pairs of these two shirts can be ordered (the same variant twice needs 2 per pair). */
    private void ensureEnoughForPair(ProductVariant first, ProductVariant second, int pairs) {
        Map<Long, Integer> available = productMapper.availableByVariantId(List.of(first, second));
        int pairsLeft = pairsLeft(first, second, available);
        if (pairs > pairsLeft) {
            throw new BadRequestException(pairsLeft == 0
                    ? "Cặp áo này đã hết hàng, hãy chọn màu / size khác"
                    : "Chỉ còn đủ hàng cho " + pairsLeft + " cặp");
        }
    }

    private static int pairsLeft(ProductVariant first, ProductVariant second, Map<Long, Integer> available) {
        int a = available.getOrDefault(first.getVariantId(), 0);
        if (first.getVariantId().equals(second.getVariantId())) {
            return a / 2;
        }
        return Math.min(a, available.getOrDefault(second.getVariantId(), 0));
    }

    private CartItemResponse toResponse(CartItem item) {
        return toResponses(item.getPairGroupId() == null ? List.of(item)
                : cartItemRepository.findByCustomerIdAndPairGroupId(item.getCustomerId(), item.getPairGroupId())).stream()
                .filter(response -> Objects.equals(response.getCartItemId(), item.getCartItemId()))
                .findFirst().orElseThrow();
    }

    private List<CartItemResponse> toResponses(List<CartItem> lines) {
        List<CartItem> ordered = keepPairsTogether(lines);
        Map<Long, Integer> available = productMapper.availableByVariantId(ordered.stream().map(CartItem::getVariant).toList());
        Map<Long, CartLinePricing.LinePrice> prices = linePricing.pricesOf(ordered);
        return ordered.stream().map(line -> toResponse(line, available, prices, ordered)).toList();
    }

    /** available: what can still be ordered per variant id (stock minus pending online orders). */
    private CartItemResponse toResponse(CartItem item, Map<Long, Integer> available,
                                        Map<Long, CartLinePricing.LinePrice> prices, List<CartItem> lines) {
        ProductVariant variant = item.getVariant();
        int left = available.getOrDefault(variant.getVariantId(), 0);
        String reason;
        if (!isSellable(variant)) {
            reason = "Sản phẩm đã ngừng bán";
        } else if (item.getPairGroupId() != null) {
            CartItem partner = lines.stream()
                    .filter(other -> item.getPairGroupId().equals(other.getPairGroupId()) && !Objects.equals(other.getCartItemId(), item.getCartItemId()))
                    .findFirst().orElse(null);
            if (!Boolean.TRUE.equals(variant.getProduct().getAllowPair())) {
                reason = PAIR_NOT_SOLD;
            } else if (partner == null || !isSellable(partner.getVariant())) {
                reason = "Áo còn lại của cặp đã ngừng bán, hãy xoá cặp";
            } else {
                int pairsLeft = pairsLeft(variant, partner.getVariant(), available);
                reason = pairsLeft == 0 ? "Cặp áo này đã hết hàng"
                        : item.getQuantity() > pairsLeft ? "Chỉ còn đủ hàng cho " + pairsLeft + " cặp, vui lòng giảm số cặp"
                        : null;
            }
        } else {
            reason = left == 0 ? "Sản phẩm đã hết hàng"
                    : item.getQuantity() > left ? "Chỉ còn " + left + " sản phẩm có thể đặt, vui lòng giảm số lượng"
                    : null;
        }
        CartLinePricing.LinePrice price = prices.get(item.getCartItemId());
        BigDecimal unitPrice = price.unitPrice();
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
                .productName(variant.getProduct() != null ? variant.getProduct().getProductName() : "")
                .size(variant.getSize())
                .color(variant.getColor())
                .gender(variant.getGender())
                .quantity(item.getQuantity())
                .unitPrice(unitPrice)
                .originalUnitPrice(price.originalUnitPrice())
                .lineTotal(lineTotal)
                .pairGroupId(item.getPairGroupId())
                .pairPrice(price.pairPrice())
                .pairOriginalPrice(price.pairOriginalPrice())
                .imageUrl(imageUrl)
                .available(reason == null)
                .unavailableReason(reason)
                .availableQuantity(left)
                .build();
    }
}
