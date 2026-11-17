package com.lovetee.inventory.service;

import com.lovetee.common.exception.ConflictException;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Cost (giá vốn) = weighted average of the purchases; a sale price under it needs the admin's confirmation. */
class CostPriceTest {

    @Test
    void theFirstPurchaseSetsTheCost() {
        assertThat(InventoryService.averageCost(null, 0, BigDecimal.valueOf(120_000), 10)).isEqualByComparingTo("120000");
    }

    @Test
    void laterPurchasesAverageWithTheStockOnHand() {
        // 10 at 100.000 then 30 at 140.000 -> (1.000.000 + 4.200.000) / 40 = 130.000
        assertThat(InventoryService.averageCost(BigDecimal.valueOf(100_000), 10, BigDecimal.valueOf(140_000), 30))
                .isEqualByComparingTo("130000");
        // nothing left on hand: the new price is the cost
        assertThat(InventoryService.averageCost(BigDecimal.valueOf(100_000), 0, BigDecimal.valueOf(90_000), 5))
                .isEqualByComparingTo("90000");
    }

    private static ProductVariant variant(long salePrice, Long cost) {
        Product product = Product.builder().priceBase(BigDecimal.valueOf(salePrice)).build();
        return ProductVariant.builder().sku("SP000005-DEN-M").product(product).isActive(true)
                .costPrice(cost == null ? null : BigDecimal.valueOf(cost)).build();
    }

    @Test
    void aSalePriceUnderTheCostIsRefusedUnlessConfirmed() {
        List<ProductVariant> loss = List.of(variant(300_000, 600_000L));

        assertThatThrownBy(() -> com.lovetee.product.service.AdminProductServiceAccess.refuseBelowCost(loss, null))
                .isInstanceOf(ConflictException.class)
                .hasMessageStartingWith("Giá bán thấp hơn giá vốn")
                .hasMessageContaining("SP000005-DEN-M");
        assertThatCode(() -> com.lovetee.product.service.AdminProductServiceAccess.refuseBelowCost(loss, true))
                .doesNotThrowAnyException();
    }

    @Test
    void noCostOrAProfitablePriceIsAccepted() {
        assertThatCode(() -> com.lovetee.product.service.AdminProductServiceAccess.refuseBelowCost(
                List.of(variant(300_000, null), variant(300_000, 200_000L)), null)).doesNotThrowAnyException();
    }
}
