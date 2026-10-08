package com.lovetee.inventory.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.inventory.entity.StockMovement;
import com.lovetee.inventory.entity.StockMovementType;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Every stock change writes one ledger row; stock never goes below 0; a cancelled invoice gets back what it took. */
class InventoryServiceTest {

    private final InMemoryStock stock = new InMemoryStock().stock(1, 10, 5);

    @Test
    void aChangeUpdatesTheStockAndWritesOneMovement() {
        int after = stock.service.change(1, 10, -2, StockMovementType.POS_SALE, "Bán tại quầy INV1", 99, 7);

        assertThat(after).isEqualTo(3);
        assertThat(stock.quantity(1, 10)).isEqualTo(3);
        assertThat(stock.movements).singleElement().satisfies(movement -> {
            assertThat(movement.getChangeQty()).isEqualTo(-2);
            assertThat(movement.getQtyAfter()).isEqualTo(3);
            assertThat(movement.getType()).isEqualTo("pos_sale");
            assertThat(movement.getInvoiceId()).isEqualTo(99);
            assertThat(movement.getCreatedByAccountId()).isEqualTo(7);
            assertThat(movement.getCreatedAt()).isEqualTo(InMemoryStock.NOW);
        });
    }

    @Test
    void stockNeverGoesBelowZero() {
        assertThatThrownBy(() -> stock.service.change(1, 10, -6, StockMovementType.POS_SALE, null, null, 7))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("SKU-10").hasMessageContaining("còn 5, cần 6");
        assertThat(stock.quantity(1, 10)).isEqualTo(5);
        assertThat(stock.movements).isEmpty();
    }

    @Test
    void importCreatesAMissingStockRow() {
        stock.service.change(2, 10, 4, StockMovementType.IMPORT, "Nhập hàng", null, 7);
        assertThat(stock.quantity(2, 10)).isEqualTo(4);
        assertThat(stock.movements.get(0).getQtyAfter()).isEqualTo(4);
    }

    @Test
    void adjustingWritesTheDifference() {
        stock.service.setQuantity(1, 10, 2, StockMovementType.ADJUST, "Kiểm kê thiếu 3", 7, null, true);
        assertThat(stock.quantity(1, 10)).isEqualTo(2);
        assertThat(stock.movements).singleElement().extracting(StockMovement::getChangeQty).isEqualTo(-3);
    }

    @Test
    void adjustingToTheSameQuantityIsRefusedOnTheStockScreen() {
        assertThatThrownBy(() -> stock.service.setQuantity(1, 10, 5, StockMovementType.ADJUST, "Kiểm kê", 7, null, true))
                .isInstanceOf(BadRequestException.class);
        assertThat(stock.movements).isEmpty();
    }

    @Test
    void cancellingAnInvoiceRestoresExactlyWhatItTookOnce() {
        stock.stock(1, 11, 4);
        stock.service.change(1, 10, -2, StockMovementType.POS_SALE, "sale", 50, 7);
        stock.service.change(1, 11, -1, StockMovementType.POS_SALE, "sale", 50, 7);

        assertThat(stock.service.restoreInvoice(50, "INV50", 8)).isTrue();
        assertThat(stock.quantity(1, 10)).isEqualTo(5);
        assertThat(stock.quantity(1, 11)).isEqualTo(4);
        assertThat(stock.movements).filteredOn(movement -> "cancel_restore".equals(movement.getType()))
                .extracting(StockMovement::getChangeQty).containsExactly(2, 1);

        // a second restore of the same invoice finds nothing outstanding
        stock.service.restoreInvoice(50, "INV50", 8);
        assertThat(stock.quantity(1, 10)).isEqualTo(5);
    }

    @Test
    void anInvoiceWithoutSaleMovementReportsIt() {
        assertThat(stock.service.restoreInvoice(77, "INV77", 8)).isFalse();
    }
}
