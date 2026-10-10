package com.lovetee.inventory.service;

import com.lovetee.inventory.entity.StockMovement;
import com.lovetee.inventory.entity.StockMovementType;
import com.lovetee.inventory.service.InventoryService.WriteOff;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** "Ngừng kinh doanh": the whole stock of the SKUs goes to 0 everywhere, with one 'discontinue' movement per row. */
class DiscontinueStockTest {

    private final InMemoryStock stock = new InMemoryStock()
            .stock(1, 10, 4)   // store 1: SKU 10 x4
            .stock(2, 10, 3)   // warehouse 2: SKU 10 x3
            .stock(2, 11, 0)   // SKU 11 already out of stock
            .stock(1, 12, 9);  // another product, untouched

    @Test
    void thePreviewCountsSkusWithStockAndUnits() {
        WriteOff preview = stock.service.stockOfVariants(List.of(10, 11));

        assertThat(preview.skuCount()).isEqualTo(1);
        assertThat(preview.units()).isEqualTo(7);
        assertThat(stock.movements).isEmpty();
    }

    @Test
    void everyStockRowGoesToZeroWithItsOwnMovement() {
        WriteOff done = stock.service.writeOffVariants(List.of(10, 11), "Ngừng kinh doanh sản phẩm SP000010", 7);

        assertThat(done.skuCount()).isEqualTo(1);
        assertThat(done.units()).isEqualTo(7);
        assertThat(stock.quantity(1, 10)).isZero();
        assertThat(stock.quantity(2, 10)).isZero();
        assertThat(stock.quantity(1, 12)).isEqualTo(9);
        assertThat(stock.movements).hasSize(2).allSatisfy(movement -> {
            assertThat(movement.getType()).isEqualTo("discontinue");
            assertThat(movement.getQtyAfter()).isZero();
            assertThat(movement.getReason()).isEqualTo("Ngừng kinh doanh sản phẩm SP000010");
            assertThat(movement.getCreatedByAccountId()).isEqualTo(7);
        });
        assertThat(stock.movements).extracting(StockMovement::getChangeQty).containsExactly(-4, -3);
    }

    @Test
    void theLedgerStillMatchesTheStock() {
        stock.service.writeOffVariants(List.of(10), "Ngừng kinh doanh", 7);
        int ledger = stock.movements.stream().filter(movement -> movement.getVariantId() == 10 && movement.getStoreId() == 1)
                .mapToInt(StockMovement::getChangeQty).sum();
        // opening stock 4 + ledger = current stock
        assertThat(4 + ledger).isEqualTo(stock.quantity(1, 10));
    }

    @Test
    void goodsOfADiscontinuedSkuComingBackFromACancelledOrderAreWrittenOffToo() {
        stock.service.change(2, 10, -2, StockMovementType.ONLINE_SALE, "Xuất đơn INV9", 9, 7);
        stock.discontinued.add(10L);
        stock.service.writeOffVariants(List.of(10), "Ngừng kinh doanh", 7);

        stock.service.restoreInvoice(9, "INV9", 7);

        assertThat(stock.quantity(2, 10)).isZero();
        assertThat(stock.movements).extracting(StockMovement::getType)
                .containsSubsequence("cancel_restore", "discontinue");
    }
}
