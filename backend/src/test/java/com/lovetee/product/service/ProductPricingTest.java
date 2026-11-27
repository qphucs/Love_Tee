package com.lovetee.product.service;

import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;

import static org.assertj.core.api.Assertions.assertThat;

class ProductPricingTest {

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 11, 28, 10, 0);

    private final ProductPricing pricing = new ProductPricing(Clock.fixed(NOW.atZone(ZONE).toInstant(), ZONE));

    private static Product product(long base) {
        return Product.builder().productId(1L).priceBase(BigDecimal.valueOf(base)).allowPair(false).build();
    }

    private static ProductVariant variant(Product product, Long ownPrice) {
        return ProductVariant.builder().variantId(ownPrice == null ? 1L : 2L).product(product)
                .priceOverride(ownPrice == null ? null : BigDecimal.valueOf(ownPrice)).build();
    }

    private static BigDecimal vnd(long value) {
        return BigDecimal.valueOf(value);
    }

    @Test
    void withoutSaleASingleShirtCostsItsOriginalPrice() {
        Product product = product(250_000);
        ProductPricing.Price price = pricing.single(variant(product, null));
        assertThat(price.price()).isEqualByComparingTo(vnd(250_000));
        assertThat(price.discounted()).isFalse();
        assertThat(price.percentOff()).isZero();
    }

    @Test
    void singleSaleReplacesTheSharedPriceAndGivesTheSamePercentToOwnPrices() {
        Product product = product(250_000);
        product.setSalePrice(vnd(200_000)); // -20%
        assertThat(pricing.single(variant(product, null)).price()).isEqualByComparingTo(vnd(200_000));
        ProductPricing.Price own = pricing.single(variant(product, 300_000L));
        assertThat(own.original()).isEqualByComparingTo(vnd(300_000));
        assertThat(own.price()).isEqualByComparingTo(vnd(240_000));
        assertThat(own.percentOff()).isEqualTo(20);
        assertThat(own.saved()).isEqualByComparingTo(vnd(60_000));
    }

    @Test
    void sameShareIsRoundedToAThousand() {
        Product product = product(300_000);
        product.setSalePrice(vnd(199_000));
        // 285.000 x 199/300 = 189.050 -> 189.000
        assertThat(pricing.single(variant(product, 285_000L)).price()).isEqualByComparingTo(vnd(189_000));
    }

    @Test
    void saleAppliesOnlyInsideItsWindowEndExcluded() {
        Product product = product(250_000);
        product.setSalePrice(vnd(200_000));
        product.setSaleStartsAt(NOW.plusHours(1));
        assertThat(pricing.saleActive(product)).isFalse();
        product.setSaleStartsAt(NOW.minusDays(1));
        product.setSaleEndsAt(NOW);
        assertThat(pricing.saleActive(product)).isFalse();
        product.setSaleEndsAt(NOW.plusSeconds(1));
        assertThat(pricing.saleActive(product)).isTrue();
        product.setSaleStartsAt(null);
        product.setSaleEndsAt(null);
        assertThat(pricing.saleActive(product)).isTrue();
    }

    @Test
    void pairWithoutPairSaleCostsTwoOriginalPricesEvenWhenSingleIsOnSale() {
        Product product = product(250_000);
        product.setAllowPair(true);
        product.setSalePrice(vnd(200_000));
        ProductPricing.PairPrice pair = pricing.pair(variant(product, null), variant(product, null));
        assertThat(pair.original()).isEqualByComparingTo(vnd(500_000));
        assertThat(pair.price()).isEqualByComparingTo(vnd(500_000));
        assertThat(pair.discounted()).isFalse();
    }

    @Test
    void pairSaleIsThePairPriceAndIsSplitBetweenTheTwoShirts() {
        Product product = product(250_000);
        product.setAllowPair(true);
        product.setPairPrice(vnd(450_001));
        ProductPricing.PairPrice pair = pricing.pair(variant(product, null), variant(product, null));
        assertThat(pair.price()).isEqualByComparingTo(vnd(450_001));
        assertThat(pair.firstShare().add(pair.secondShare())).isEqualByComparingTo(vnd(450_001));
        assertThat(pair.percentOff()).isEqualTo(10);
    }

    @Test
    void pairWithAnOwnPriceGetsTheSamePercentAndProportionalShares() {
        Product product = product(250_000);
        product.setAllowPair(true);
        product.setPairPrice(vnd(400_000)); // -20% on 500.000
        ProductPricing.PairPrice pair = pricing.pair(variant(product, null), variant(product, 350_000L));
        assertThat(pair.original()).isEqualByComparingTo(vnd(600_000));
        assertThat(pair.price()).isEqualByComparingTo(vnd(480_000));
        assertThat(pair.firstShare()).isEqualByComparingTo(vnd(200_000));
        assertThat(pair.secondShare()).isEqualByComparingTo(vnd(280_000));
    }

    @Test
    void pairPriceNeedsThePairOptionAndItsWindow() {
        Product product = product(250_000);
        product.setPairPrice(vnd(450_000));
        assertThat(pricing.pairSaleActive(product)).isFalse();
        product.setAllowPair(true);
        assertThat(pricing.pairSaleActive(product)).isTrue();
        product.setPairSaleEndsAt(NOW.minusMinutes(1));
        assertThat(pricing.pairSaleActive(product)).isFalse();
    }

    @Test
    void invalidSaleValuesAreIgnored() {
        Product product = product(250_000);
        product.setSalePrice(vnd(260_000));
        assertThat(pricing.single(variant(product, null)).price()).isEqualByComparingTo(vnd(250_000));
        product.setAllowPair(true);
        product.setPairPrice(vnd(500_000));
        assertThat(pricing.pairSaleActive(product)).isFalse();
    }
}
