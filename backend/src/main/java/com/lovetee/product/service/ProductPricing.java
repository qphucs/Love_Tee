package com.lovetee.product.service;

import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Optional;

/**
 * The one place that decides what a shirt or a pair costs right now (shop, cart, checkout, invoice, POS).
 * <ul>
 *   <li>Original price of a shirt: the variant's own price, else the product's shared price ({@link
 *       ProductVariant#getEffectivePrice()}).</li>
 *   <li>Sale campaign ("Chương trình giảm giá", {@link PromotionLookup}): while a campaign runs for the product, a
 *       shirt costs its original price x (100 - percent) / 100, rounded to 1.000 ₫. This is the price before
 *       vouchers.</li>
 *   <li>Pair ("Áo cặp", only when the product allows pairs): original = the two original prices. products.pair_price is
 *       the price of a pair of two shirts at the shared price while its window is open; a pair with a variant at its
 *       own price gets the same percentage off, rounded to 1.000 ₫. A running campaign takes its percentage off the
 *       original pair too; the pair costs the lower of the two, so it is never dearer than two shirts on sale.
 *       The pair price is split between the two shirts in proportion to their original prices (the halves always add
 *       up to the pair price), so returning one shirt refunds its own share.</li>
 * </ul>
 * A window end is excluded ([start, end)); a missing start or end leaves that side open. A discounted price is never
 * above the original one.
 */
@Component
public class ProductPricing {

    private static final BigDecimal THOUSAND = BigDecimal.valueOf(1000);
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private final Clock clock;
    private final PromotionLookup promotions;

    /** Prices without any sale campaign (tests). */
    public ProductPricing(Clock clock) {
        this(clock, PromotionLookup.NONE);
    }

    @Autowired
    public ProductPricing(Clock clock, PromotionLookup promotions) {
        this.clock = clock;
        this.promotions = promotions;
    }

    /** Price of one shirt bought on its own. */
    public record Price(BigDecimal original, BigDecimal price) {

        public boolean discounted() {
            return price.compareTo(original) < 0;
        }

        public BigDecimal saved() {
            return original.subtract(price);
        }

        /** Percentage off, rounded (0 when not discounted). */
        public int percentOff() {
            return ProductPricing.percentOff(original, price);
        }
    }

    /** Price of one pair and the share of each of its two shirts. */
    public record PairPrice(BigDecimal original, BigDecimal price, BigDecimal firstShare, BigDecimal secondShare) {

        public boolean discounted() {
            return price.compareTo(original) < 0;
        }

        public BigDecimal saved() {
            return original.subtract(price);
        }

        public int percentOff() {
            return ProductPricing.percentOff(original, price);
        }
    }

    public LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    /** The sale campaign running now for the product, if any. */
    public Optional<PromotionLookup.RunningPromotion> promotionOf(Product product) {
        return product == null || product.getProductId() == null ? Optional.empty()
                : promotions.runningFor(product.getProductId());
    }

    /** A sale campaign applies to the product now. */
    public boolean saleActive(Product product) {
        return promotionOf(product).isPresent();
    }

    /** The pair sale of the product applies now (the product must allow pairs). */
    public boolean pairSaleActive(Product product) {
        return product != null && Boolean.TRUE.equals(product.getAllowPair()) && positive(product.getPairPrice())
                && positive(product.getPriceBase())
                && product.getPairPrice().compareTo(product.getPriceBase().multiply(BigDecimal.TWO)) < 0
                && open(product.getPairSaleStartsAt(), product.getPairSaleEndsAt());
    }

    /** Price of one shirt bought on its own, now. */
    public Price single(ProductVariant variant) {
        BigDecimal original = money(variant.getEffectivePrice());
        Optional<PromotionLookup.RunningPromotion> promotion = promotionOf(variant.getProduct());
        if (promotion.isEmpty()) {
            return new Price(original, original);
        }
        return new Price(original, cap(afterPercent(original, promotion.get().percent()), original));
    }

    /** Price of one pair made of these two shirts (they may be the same variant), now. */
    public PairPrice pair(ProductVariant first, ProductVariant second) {
        BigDecimal firstOriginal = money(first.getEffectivePrice());
        BigDecimal secondOriginal = money(second.getEffectivePrice());
        BigDecimal original = firstOriginal.add(secondOriginal);
        Product product = first.getProduct();
        BigDecimal price = original;
        if (pairSaleActive(product)) {
            BigDecimal sharedPair = product.getPriceBase().multiply(BigDecimal.TWO);
            price = usesSharedPrice(first) && usesSharedPrice(second)
                    ? money(product.getPairPrice())
                    : sameShare(original, product.getPairPrice(), sharedPair);
            price = cap(price, original);
        }
        Optional<PromotionLookup.RunningPromotion> promotion = promotionOf(product);
        if (promotion.isPresent()) {
            price = price.min(cap(afterPercent(original, promotion.get().percent()), original));
        }
        BigDecimal firstShare = original.signum() == 0
                ? price.divide(BigDecimal.TWO, 0, RoundingMode.DOWN)
                : price.multiply(firstOriginal).divide(original, 0, RoundingMode.HALF_UP);
        return new PairPrice(original, price, firstShare, price.subtract(firstShare));
    }

    /** Percentage off between an original and a discounted price, rounded; 0 when there is no discount. */
    public static int percentOff(BigDecimal original, BigDecimal price) {
        if (original == null || price == null || original.signum() <= 0 || price.compareTo(original) >= 0) {
            return 0;
        }
        return original.subtract(price).multiply(HUNDRED).divide(original, 0, RoundingMode.HALF_UP).intValue();
    }

    /** original x (100 - percent) / 100, rounded to 1.000 ₫. */
    public static BigDecimal afterPercent(BigDecimal original, int percent) {
        return sameShare(original, BigDecimal.valueOf(100L - percent), HUNDRED);
    }

    private boolean open(LocalDateTime startsAt, LocalDateTime endsAt) {
        LocalDateTime now = now();
        return (startsAt == null || !now.isBefore(startsAt)) && (endsAt == null || now.isBefore(endsAt));
    }

    private static boolean usesSharedPrice(ProductVariant variant) {
        BigDecimal own = variant.getPriceOverride();
        return own == null || own.signum() <= 0;
    }

    /** original x (discounted / reference), rounded to 1.000 ₫: the same percentage off as the shared price. */
    private static BigDecimal sameShare(BigDecimal original, BigDecimal discounted, BigDecimal reference) {
        if (!positive(reference)) {
            return original;
        }
        return original.multiply(discounted)
                .divide(reference.multiply(THOUSAND), 0, RoundingMode.HALF_UP)
                .multiply(THOUSAND);
    }

    private static BigDecimal cap(BigDecimal price, BigDecimal original) {
        if (price.signum() <= 0 || price.compareTo(original) > 0) {
            return original;
        }
        return price;
    }

    private static BigDecimal money(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value.setScale(0, RoundingMode.HALF_UP);
    }

    private static boolean positive(BigDecimal value) {
        return value != null && value.signum() > 0;
    }
}
