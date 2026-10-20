package com.lovetee.inventory.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.inventory.entity.StockMovement;
import com.lovetee.inventory.entity.StockMovementType;
import com.lovetee.inventory.service.InventoryService.StockLevel;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.*;
import java.util.concurrent.locks.ReentrantLock;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

/**
 * One stock per variant. Every stock change writes one ledger row; stock never goes below 0; a cancelled invoice gets
 * back what it took; what can be sold online is the stock minus the pending online orders.
 */
class InventoryServiceTest {

    private final InMemoryStock stock = new InMemoryStock().stock(10, 5);

    @Test
    void aChangeUpdatesTheStockAndWritesOneMovement() {
        int after = stock.service.change(10, -2, StockMovementType.POS_SALE, "Bán tại quầy INV1", 99, 7);

        assertThat(after).isEqualTo(3);
        assertThat(stock.quantity(10)).isEqualTo(3);
        assertThat(stock.movements).singleElement().satisfies(movement -> {
            assertThat(movement.getVariantId()).isEqualTo(10);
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
        assertThatThrownBy(() -> stock.service.change(10, -6, StockMovementType.POS_SALE, null, null, 7))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("SKU-10").hasMessageContaining("còn 5, cần 6");
        assertThat(stock.quantity(10)).isEqualTo(5);
        assertThat(stock.movements).isEmpty();
    }

    @Test
    void importCreatesAMissingStockRow() {
        stock.service.change(20, 4, StockMovementType.IMPORT, "Nhập hàng", null, 7);
        assertThat(stock.quantity(20)).isEqualTo(4);
        assertThat(stock.movements.get(0).getQtyAfter()).isEqualTo(4);
    }

    @Test
    void receiptsAddUpInTheOneStock() {
        // the two old stock rows of a SKU (5 and 7) end as one stock of 12, equal to its ledger
        stock.service.change(30, 5, StockMovementType.IMPORT, "Nhập hàng", null, 7);
        stock.service.change(30, 7, StockMovementType.IMPORT, "Nhập hàng", null, 7);
        assertThat(stock.quantity(30)).isEqualTo(12);
        assertThat(stock.ledgerTotal(30)).isEqualTo(12);
    }

    @Test
    void adjustingWritesTheDifference() {
        stock.service.setQuantity(10, 2, StockMovementType.ADJUST, "Kiểm kê thiếu 3", 7, null, true);
        assertThat(stock.quantity(10)).isEqualTo(2);
        assertThat(stock.movements).singleElement().extracting(StockMovement::getChangeQty).isEqualTo(-3);
    }

    @Test
    void adjustingToTheSameQuantityIsRefusedOnTheStockScreen() {
        assertThatThrownBy(() -> stock.service.setQuantity(10, 5, StockMovementType.ADJUST, "Kiểm kê", 7, null, true))
                .isInstanceOf(BadRequestException.class);
        assertThat(stock.movements).isEmpty();
    }

    @Test
    void cancellingAnInvoiceRestoresExactlyWhatItTookOnce() {
        stock.stock(11, 4);
        stock.service.change(10, -2, StockMovementType.POS_SALE, "sale", 50, 7);
        stock.service.change(11, -1, StockMovementType.POS_SALE, "sale", 50, 7);

        assertThat(stock.service.restoreInvoice(50, "INV50", 8)).isTrue();
        assertThat(stock.quantity(10)).isEqualTo(5);
        assertThat(stock.quantity(11)).isEqualTo(4);
        assertThat(stock.movements).filteredOn(movement -> "cancel_restore".equals(movement.getType()))
                .extracting(StockMovement::getChangeQty).containsExactly(2, 1);

        // a second restore of the same invoice finds nothing outstanding
        stock.service.restoreInvoice(50, "INV50", 8);
        assertThat(stock.quantity(10)).isEqualTo(5);
    }

    @Test
    void anInvoiceWithoutSaleMovementReportsIt() {
        assertThat(stock.service.restoreInvoice(77, "INV77", 8)).isFalse();
    }

    // ---------------------------------------------------------------- available to sell

    @Test
    void availableExcludesPendingOnlineOrders() {
        stock.stock(11, 2).reserve(10, 3).reserve(11, 5);

        Map<Integer, StockLevel> levels = stock.service.levels(List.of(10, 11, 12));

        assertThat(levels.get(10)).isEqualTo(new StockLevel(5, 3));
        assertThat(levels.get(10).available()).isEqualTo(2);
        // more held than on hand (the counter sold some after a warning): never below 0
        assertThat(levels.get(11).available()).isZero();
        // never stocked
        assertThat(levels.get(12)).isEqualTo(StockLevel.NONE);
    }

    @Test
    void anOrderWithinWhatIsAvailablePasses() {
        stock.reserve(10, 3);
        stock.service.lockAvailable(Map.of(10, 2));
        assertThat(stock.movements).isEmpty(); // placing an order does not move stock: confirming it does
    }

    @Test
    void anOrderOverWhatIsAvailableNamesTheProductAndWhatIsLeft() {
        stock.reserve(10, 3);
        assertThatThrownBy(() -> stock.service.lockAvailable(Map.of(10, 3)))
                .isInstanceOf(ConflictException.class)
                .hasMessage("\"Áo #10\" (size M, màu Trắng) chỉ còn 2 sản phẩm có thể đặt (bạn đặt 3)");
    }

    /**
     * Two customers order the last unit at the same moment. The stock row lock (PESSIMISTIC_WRITE in the database) is
     * played by a ReentrantLock held from findForUpdate until the order is "committed" (it becomes a pending order).
     * The second customer waits for the lock, then sees the first order among the pending ones and is refused.
     */
    @Test
    void twoConcurrentOrdersCannotSellTheLastUnitTwice() throws Exception {
        InMemoryStock last = new InMemoryStock().stock(40, 1);
        ReentrantLock rowLock = new ReentrantLock();
        when(last.inventoryRepository.findForUpdate(40)).thenAnswer(call -> {
            rowLock.lock();
            return Optional.ofNullable(last.rows.get(40));
        });
        CountDownLatch firstHoldsTheLock = new CountDownLatch(1);
        CountDownLatch secondIsWaiting = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<String> first = pool.submit(() -> {
                try {
                    last.service.lockAvailable(Map.of(40, 1));
                    firstHoldsTheLock.countDown();
                    secondIsWaiting.await(5, TimeUnit.SECONDS);
                    Thread.sleep(100); // the second one is now blocked on the lock
                    last.reserve(40, 1); // the order is saved as pending...
                    return "placed";
                } finally {
                    while (rowLock.isHeldByCurrentThread()) {
                        rowLock.unlock(); // ...and the commit releases the row lock
                    }
                }
            });
            Future<String> second = pool.submit(() -> {
                firstHoldsTheLock.await(5, TimeUnit.SECONDS);
                secondIsWaiting.countDown();
                try {
                    last.service.lockAvailable(Map.of(40, 1));
                    last.reserve(40, 1);
                    return "placed";
                } catch (ConflictException e) {
                    return e.getMessage();
                } finally {
                    while (rowLock.isHeldByCurrentThread()) {
                        rowLock.unlock();
                    }
                }
            });

            assertThat(first.get(10, TimeUnit.SECONDS)).isEqualTo("placed");
            assertThat(second.get(10, TimeUnit.SECONDS)).contains("đã hết hàng");
            assertThat(last.reserved.get(40)).isEqualTo(1); // one unit, one order
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void anOrderOfASoldOutVariantIsRefused() {
        stock.reserve(10, 5);
        assertThatThrownBy(() -> stock.service.lockAvailable(Map.of(10, 1)))
                .isInstanceOf(ConflictException.class)
                .hasMessage("\"Áo #10\" (size M, màu Trắng) đã hết hàng, vui lòng xoá khỏi đơn");
    }
}
