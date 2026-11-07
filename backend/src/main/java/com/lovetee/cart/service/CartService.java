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
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductImage;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.product.service.ProductMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class CartService {

    private final CartItemRepository cartItemRepository;
    private final ProductVariantRepository variantRepository;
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
        Map<String, List<CartItem>> pairs = pairGroups(cartItems);

        boolean unavailable = false;
        for (CartItem item : cartItems) {
            CartItemResponse response = toResponse(item, available, pairs);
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
     * reloads instead of ordering something else than what is on screen. A pair is ordered whole: its two lines stay
     * next to each other, and one of them alone is refused.
     */
    @Transactional(readOnly = true)
    public List<CartItem> selectItems(Long customerId, Collection<Long> cartItemIds) {
        List<CartItem> all = cartItemRepository.findByCustomerIdOrderByUpdatedAtDesc(customerId);
        if (cartItemIds == null) {
            return keepPairsTogether(all);
        }
        LinkedHashSet<Long> wanted = new LinkedHashSet<>(cartItemIds);
        if (wanted.isEmpty()) {
            throw new BadRequestException("Vui lòng chọn ít nhất một sản phẩm để thanh toán");
        }
        List<CartItem> selected = all.stream().filter(item -> wanted.contains(item.getCartItemId())).toList();
        if (selected.size() != wanted.size()) {
            throw new ConflictException("Giỏ hàng đã thay đổi, có sản phẩm đã chọn không còn trong giỏ. Vui lòng tải lại giỏ hàng");
        }
        Set<String> wantedPairs = new HashSet<>();
        selected.forEach(item -> { if (item.getPairGroupId() != null) wantedPairs.add(item.getPairGroupId()); });
        boolean halfPair = all.stream().anyMatch(item -> wantedPairs.contains(item.getPairGroupId()) && !wanted.contains(item.getCartItemId()));
        if (halfPair) {
            throw new ConflictException("Cặp áo phải được chọn cả hai áo. Vui lòng tải lại giỏ hàng");
        }
        return keepPairsTogether(selected);
    }

    private static List<CartItem> keepPairsTogether(List<CartItem> lines) {
        Map<String, List<CartItem>> pairs = pairGroups(lines);
        List<CartItem> ordered = new ArrayList<>();
        Set<String> placed = new HashSet<>();
        for (CartItem line : lines) {
            if (line.getPairGroupId() == null) {
                ordered.add(line);
            } else if (placed.add(line.getPairGroupId())) {
                ordered.addAll(pairs.get(line.getPairGroupId()));
            }
        }
        return ordered;
    }

    /** The lines of each pair among these lines, oldest line first (the same order every time: it decides who gets the odd đồng). */
    public static Map<String, List<CartItem>> pairGroups(Collection<CartItem> lines) {
        Map<String, List<CartItem>> pairs = new LinkedHashMap<>();
        lines.stream().filter(line -> line.getPairGroupId() != null)
                .sorted(Comparator.comparing(CartItem::getCartItemId, Comparator.nullsLast(Comparator.naturalOrder())))
                .forEach(line -> pairs.computeIfAbsent(line.getPairGroupId(), id -> new ArrayList<>()).add(line));
        return pairs;
    }

    /** Both shirts are on sale and the product still sells pairs. */
    public static boolean isPairSellable(List<CartItem> pair) {
        return pair != null && pair.size() == 2 && pair.stream().allMatch(line -> isSellable(line.getVariant())
                && Boolean.TRUE.equals(line.getVariant().getProduct().getAllowPair()));
    }

    /**
     * Price of one unit of a line. A single line: the price of its variant. A pair: half of the pair price for the first
     * line (whole đồng), the rest for the second one, so the two always add up to the pair price.
     */
    public static BigDecimal unitPriceOf(CartItem line, Map<String, List<CartItem>> pairs) {
        List<CartItem> pair = line.getPairGroupId() == null ? null : pairs.get(line.getPairGroupId());
        if (pair == null || pair.size() != 2) {
            return line.getVariant().getEffectivePrice();
        }
        BigDecimal pairPrice = line.getVariant().getProduct().getEffectivePairPrice();
        BigDecimal first = pairPrice.divide(BigDecimal.valueOf(2), 0, RoundingMode.DOWN);
        return pair.get(0) == line ? first : pairPrice.subtract(first);
    }

    /** Two shirts of one product as one pair; the same two shirts already in the cart get a higher quantity. */
    public List<CartItemResponse> addPair(Long customerId, AddPairToCartRequest request) {
        ProductVariant first = pairShirt(request.getFirstVariantId());
        ProductVariant second = pairShirt(request.getSecondVariantId());
        Product product = first.getProduct();
        if (!product.getProductId().equals(second.getProduct().getProductId())) {
            throw new BadRequestException("Hai áo của một cặp phải cùng một sản phẩm");
        }
        if (!Boolean.TRUE.equals(product.getAllowPair())) {
            throw new BadRequestException("Sản phẩm này chỉ bán lẻ, không bán theo cặp");
        }
        List<Long> wanted = sortedIds(first, second);
        List<CartItem> existing = pairGroups(cartItemRepository.findByCustomerIdAndPairGroupIdIsNotNull(customerId)).values().stream()
                .filter(pair -> pair.size() == 2 && sortedIds(pair.get(0).getVariant(), pair.get(1).getVariant()).equals(wanted))
                .findFirst().orElse(null);
        int quantity = request.getQuantity() + (existing == null ? 0 : existing.get(0).getQuantity());
        ensureEnoughForPair(first, second, quantity);
        List<CartItem> lines = existing != null ? existing : List.of(
                CartItem.builder().customerId(customerId).variant(first).pairGroupId(UUID.randomUUID().toString()).build(),
                CartItem.builder().customerId(customerId).variant(second).build());
        String groupId = lines.get(0).getPairGroupId();
        List<CartItem> saved = new ArrayList<>();
        for (CartItem line : lines) {
            line.setPairGroupId(groupId);
            line.setQuantity(quantity);
            saved.add(cartItemRepository.save(line));
        }
        return pairResponses(saved);
    }

    private ProductVariant pairShirt(Long variantId) {
        ProductVariant variant = variantRepository.findById(variantId)
                .orElseThrow(() -> new ResourceNotFoundException("Product variant not found: " + variantId));
        ensureVariantIsSellable(variant);
        return variant;
    }

    private static List<Long> sortedIds(ProductVariant first, ProductVariant second) {
        return List.of(first.getVariantId(), second.getVariantId()).stream().sorted().toList();
    }

    /** quantity pairs need that many of each shirt, twice as many when both shirts are the same variant. */
    private void ensureEnoughForPair(ProductVariant first, ProductVariant second, int quantity) {
        Map<Long, Integer> left = productMapper.availableByVariantId(List.of(first, second));
        for (ProductVariant shirt : List.of(first, second)) {
            int needed = quantity * (first.getVariantId().equals(second.getVariantId()) ? 2 : 1);
            int available = left.getOrDefault(shirt.getVariantId(), 0);
            if (needed > available) {
                throw new BadRequestException(shirt.getSize() + " / " + shirt.getColor()
                        + (available == 0 ? " đã hết hàng" : " chỉ còn " + available + " cái, chưa đủ cho " + needed + " áo"));
            }
        }
    }

    private List<CartItemResponse> pairResponses(List<CartItem> lines) {
        Map<Long, Integer> available = productMapper.availableByVariantId(lines.stream().map(CartItem::getVariant).toList());
        Map<String, List<CartItem>> pairs = pairGroups(lines);
        return lines.stream().map(line -> toResponse(line, available, pairs)).toList();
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

    public CartItemResponse updateItem(Long customerId, Long cartItemId, UpdateCartItemRequest request) {
        CartItem cartItem = cartItemRepository.findByCartItemIdAndCustomerId(cartItemId, customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Cart item not found: " + cartItemId));

        Long newVariantId = request.getVariantId();
        boolean otherVariant = newVariantId != null && !newVariantId.equals(cartItem.getVariant().getVariantId());
        if (cartItem.getPairGroupId() != null) {
            if (otherVariant) {
                throw new BadRequestException("Muốn đổi màu hoặc size của cặp, hãy xoá cặp rồi thêm lại");
            }
            return updatePair(customerId, cartItem, request.getQuantity());
        }
        if (otherVariant) {
            return changeVariant(customerId, cartItem, newVariantId, request.getQuantity());
        }

        ensureVariantIsSellable(cartItem.getVariant());
        ensureEnoughStock(cartItem.getVariant(), request.getQuantity());
        cartItem.setQuantity(request.getQuantity());
        return toResponse(cartItemRepository.save(cartItem));
    }

    /** The quantity of a pair changes on both lines. */
    private CartItemResponse updatePair(Long customerId, CartItem cartItem, int quantity) {
        List<CartItem> pair = cartItemRepository.findByCustomerIdAndPairGroupId(customerId, cartItem.getPairGroupId());
        if (!isPairSellable(pairGroups(pair).get(cartItem.getPairGroupId()))) {
            throw new BadRequestException("Cặp áo này không còn bán, vui lòng xoá khỏi giỏ hàng");
        }
        ensureEnoughForPair(pair.get(0).getVariant(), pair.get(1).getVariant(), quantity);
        pair.forEach(line -> line.setQuantity(quantity));
        cartItemRepository.saveAll(pair);
        return toResponse(cartItem);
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

    public void deleteItem(Long customerId, Long cartItemId) {
        CartItem cartItem = cartItemRepository.findByCartItemIdAndCustomerId(cartItemId, customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Cart item not found: " + cartItemId));
        // a pair leaves the cart whole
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
        if (item.getPairGroupId() != null) {
            List<CartItem> pair = cartItemRepository.findByCustomerIdAndPairGroupId(item.getCustomerId(), item.getPairGroupId());
            return toResponse(item, productMapper.availableByVariantId(pair.stream().map(CartItem::getVariant).toList()), pairGroups(pair));
        }
        return toResponse(item, productMapper.availableByVariantId(List.of(item.getVariant())), Map.of());
    }

    /** available: what can still be ordered per variant id (stock minus pending online orders). */
    private CartItemResponse toResponse(CartItem item, Map<Long, Integer> available, Map<String, List<CartItem>> pairs) {
        ProductVariant variant = item.getVariant();
        List<CartItem> pair = item.getPairGroupId() == null ? null : pairs.get(item.getPairGroupId());
        int left = available.getOrDefault(variant.getVariantId(), 0);
        String reason = !isSellable(variant) ? "Sản phẩm đã ngừng bán"
                : left == 0 ? "Sản phẩm đã hết hàng"
                : item.getQuantity() > left ? "Chỉ còn " + left + " sản phẩm có thể đặt, vui lòng giảm số lượng"
                : null;
        if (item.getPairGroupId() != null) {
            left = pairsLeft(pair, available);
            reason = pairUnavailableReason(pair, item.getQuantity(), left);
        }
        BigDecimal unitPrice = unitPriceOf(item, pairs);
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
                .pairGroupId(item.getPairGroupId())
                .pairPrice(item.getPairGroupId() != null && variant.getProduct() != null ? variant.getProduct().getEffectivePairPrice() : null)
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
    }

    /** How many whole pairs can still be ordered (the same variant twice counts two per pair). */
    private static int pairsLeft(List<CartItem> pair, Map<Long, Integer> available) {
        if (pair == null || pair.isEmpty()) {
            return 0;
        }
        Map<Long, Integer> perPair = new HashMap<>();
        pair.forEach(line -> perPair.merge(line.getVariant().getVariantId(), 1, Integer::sum));
        return perPair.entrySet().stream().mapToInt(entry -> available.getOrDefault(entry.getKey(), 0) / entry.getValue()).min().orElse(0);
    }

    /** A pair is ordered whole: when one shirt cannot be bought, neither line can. */
    private static String pairUnavailableReason(List<CartItem> pair, int quantity, int pairsLeft) {
        if (pair == null || pair.size() != 2) {
            return "Cặp áo không đầy đủ, vui lòng xoá và thêm lại";
        }
        if (!pair.stream().allMatch(line -> isSellable(line.getVariant()))) {
            return "Có áo trong cặp đã ngừng bán";
        }
        if (!isPairSellable(pair)) {
            return "Sản phẩm không còn bán theo cặp";
        }
        if (pairsLeft == 0) {
            return "Có áo trong cặp đã hết hàng";
        }
        return quantity > pairsLeft ? "Chỉ còn đủ hàng cho " + pairsLeft + " cặp, vui lòng giảm số lượng" : null;
    }
}
