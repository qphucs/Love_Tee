package com.lovetee.cart.service;

import com.lovetee.cart.entity.CartItem;
import com.lovetee.product.service.ProductPricing;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Prices of cart lines now (cart, checkout preview and invoice use the same numbers).
 * A single line: the price of one shirt (sale applied). The two lines of a pair (same pairGroupId): the pair price of
 * their two variants, split between them (the older line is "Áo 1"); quantity is the number of pairs, so each line
 * total is its share x the number of pairs and the two totals add up to pair price x pairs.
 */
@Component
public class CartLinePricing {

    private final ProductPricing pricing;

    public CartLinePricing(ProductPricing pricing) {
        this.pricing = pricing;
    }

    /** Price of one unit of a line; pair fields are null for a single line. */
    public record LinePrice(BigDecimal unitPrice, BigDecimal originalUnitPrice, BigDecimal pairPrice,
                            BigDecimal pairOriginalPrice) {

        public boolean discounted() {
            return unitPrice.compareTo(originalUnitPrice) < 0;
        }
    }

    /**
     * Prices per cartItemId. A pair line whose partner is not among the lines (should not happen: the checkout needs
     * both) is priced as a single shirt.
     */
    public Map<Long, LinePrice> pricesOf(Collection<CartItem> lines) {
        Map<Long, LinePrice> prices = new HashMap<>();
        Map<String, List<CartItem>> pairs = new LinkedHashMap<>();
        for (CartItem line : lines) {
            if (line.getPairGroupId() == null) {
                prices.put(line.getCartItemId(), single(line));
            } else {
                pairs.computeIfAbsent(line.getPairGroupId(), key -> new java.util.ArrayList<>()).add(line);
            }
        }
        pairs.values().forEach(group -> {
            if (group.size() != 2) {
                group.forEach(line -> prices.put(line.getCartItemId(), single(line)));
                return;
            }
            List<CartItem> ordered = group.stream()
                    .sorted(Comparator.comparing(CartItem::getCartItemId, Comparator.nullsLast(Comparator.naturalOrder())))
                    .toList();
            CartItem first = ordered.get(0);
            CartItem second = ordered.get(1);
            ProductPricing.PairPrice pair = pricing.pair(first.getVariant(), second.getVariant());
            prices.put(first.getCartItemId(), new LinePrice(pair.firstShare(), first.getVariant().getEffectivePrice(),
                    pair.price(), pair.original()));
            prices.put(second.getCartItemId(), new LinePrice(pair.secondShare(), second.getVariant().getEffectivePrice(),
                    pair.price(), pair.original()));
        });
        return prices;
    }

    private LinePrice single(CartItem line) {
        ProductPricing.Price price = pricing.single(line.getVariant());
        return new LinePrice(price.price(), price.original(), null, null);
    }
}
